'use strict';

const TaivalSaves = (() => {
  const size = 0x61000 + 0x20000;
  const random = n => crypto.getRandomValues(new Uint8Array(n));
  const id = () => Array.from(random(16), b => b.toString(16).padStart(2, '0')).join('');

  async function database() {
    let db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('taival');
      open.onupgradeneeded = () => open.result.createObjectStore('game');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
      open.onblocked = () => reject(Error('blocked'));
    });
    db.onversionchange = () => db.close();
    const store = (name, value) => new Promise((resolve, reject) => {
      const tx = db.transaction('game', value === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('game');
      let request;
      if (name==='boundary') {
        store.delete(IDBKeyRange.bound(['draft'], ['draft', []]));
        store.put(value.profile,'profile');
        request = store.put(value.progress,'progress');
      } else if (name === 'create') {
        store.add(value.file, 'file');
        store.add({ revision:0 }, 'progress');
        request = store.add(value.profile, 'profile');
      } else if (name === 'draft' && value) {
        value.forEach((part, i) => { request = store.put(part, ['draft', i]); });
        tx.commit?.(); // without this the write dies with a page that is being left
      } else if (name === 'draft') request = store.getAll(IDBKeyRange.bound(['draft'], ['draft', []]));
      else request = value === undefined ? store.get(name) : store.put(value, name);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || Error('storage'));
    });
    store.upgrade = async () => {
      if (db.version>=2) return;
      db.close();
      db = await new Promise((resolve,reject)=>{
        const open = indexedDB.open('taival',2);
        open.onsuccess = () => resolve(open.result);
        open.onerror = open.onblocked = () => reject(Error('upgrade'));
      });
      db.onversionchange = () => db.close();
    };
    return store;
  }

  async function create(store, file, language) {
    const profile = {
      build: language + '-1', profile: id(), token: id() + id(),
      key: await crypto.subtle.generateKey({ name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']),
    };
    await store('create', { file, profile });
    return profile;
  }

  async function open(store, profile, notify) {
    const { build, key, token } = profile;
    if (!['fi-1','en-1'].includes(build) || !key || !/^[0-9a-f]{64}$/.test(token) ||
        !/^[0-9a-f]{32}$/.test(profile.profile)) throw Error('profile');
    const identity = { profile: profile.profile, build };
    let progress = await store('progress');
    const pendingTrade = profile.trade || progress?.trade;
    if (pendingTrade || progress?.upload || !progress || progress.floor!==profile.floor ||
        profile.floor && (!(progress.current?.base>=profile.floor-1) || !(progress.revision>=profile.floor))) {
      try {
        const history = await request({action:'history'});
        const trade = history.active || pendingTrade;
        const decision = trade ? await request({action:'cancel',trade}) : history.latest;
        if (decision && !['committed','cancelled'].includes(decision.outcome) || trade && !decision) throw Error();
        const {revision,record} = await remote();
        const floor = Math.max(profile.floor||0,(history.latest?.base+1)||0,decision?.outcome==='committed' ? decision.base+1 : 0);
        if (revision<floor || decision && (revision<decision.base ||
            decision.outcome==='committed' && revision===decision.base+1 && record.stamp!==decision.stamp)) throw Error();
        if (floor) await store.upgrade();
        progress = decision?.outcome==='cancelled' && progress?.current?.stamp===record.stamp
          ? {...progress,trade:null,upload:null,floor,revision,current:record}
          : {current:record,revision,floor};
        await store('boundary',{profile:{...profile,trade:null,floor},progress});
        profile.floor = floor;
        profile.trade = null;
      } catch { throw Error('waiting'); }
    }
    if (!Number.isSafeInteger(progress.revision) || progress.revision < 0 ||
        ((progress.revision || progress.pending) && !progress.current) ||
        (progress.pending && progress.pending.base !== progress.revision) ||
        (progress.successor && (!progress.pending || progress.successor.base !== progress.revision+1)) ||
        (progress.current && progress.current.stamp !== (progress.successor || progress.pending || progress.current).stamp)) {
      throw Error('progress');
    }

    function params(iv, stamp, base) {
      const additionalData = new TextEncoder().encode(JSON.stringify([identity.profile, build, stamp, base]));
      return { name:'AES-GCM', iv, additionalData };
    }

    async function seal(bytes, base) {
      if (bytes.length !== size) throw Error('size');
      const stamp = id(), iv = random(12);
      const packed = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
      const encrypted = await crypto.subtle.encrypt(params(iv, stamp, base), key, await new Response(packed).arrayBuffer());
      const blob = new Blob([iv, encrypted]);
      const ciphertext = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      return { stamp, base, ciphertext };
    }

    async function unseal(record) {
      const { stamp, base, ciphertext } = record;
      if (ciphertext.length > 710000) throw Error('size');
      const bytes = Uint8Array.from(atob(ciphertext), c => c.charCodeAt(0));
      const packed = await crypto.subtle.decrypt(params(bytes.slice(0,12), stamp, base), key, bytes.subarray(12));
      const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
      const raw = new Uint8Array(await new Response(stream).arrayBuffer());
      if (raw.length !== size) throw Error('size');
      return { state:raw.subarray(0,0x61000), battery:raw.subarray(0x61000) };
    }

    async function request(record) {
      const response = await fetch('/api/taival/save', {
        method:'POST', cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000),
        headers:{ 'X-Taival':'trade', 'Content-Type':'application/json', Authorization:'Bearer ' + token },
        body: JSON.stringify({ ...identity, ...record }),
      });
      if (!response.ok) throw Error(response.status === 409 ? 'conflict' : 'offline');
      return response.json();
    }

    let tail = Promise.resolve(), sending = false;
    function serialize(operation) {
      const result = tail.then(operation);
      tail = result.catch(() => {});
      return result;
    }

    async function commit(next) {
      await store('progress', next);
      progress = next;
      notify(next.conflict ? 'conflict' : next.pending ? 'pending' : 'synced');
    }

    let uploading;
    function sync() {
      if (!sending) uploading = upload();
      return uploading;
    }

    async function upload() {
      if (sending || progress.conflict || !progress.pending) return;
      sending = true;
      const pending = progress.pending;
      try {
        await unseal(pending);
        const { revision, head } = await request(pending);
        if (revision !== pending.base + 1 || head !== revision) throw Error('conflict');
        await serialize(() => commit({
          ...progress, revision, pending:progress.successor, successor:null,
        }));
      } catch (error) {
        if (error.message === 'conflict') {
          await serialize(() => commit({ ...progress, conflict:true })).catch(() => notify('conflict'));
        } else notify('pending');
        return;
      } finally {
        sending = false;
      }
      if (progress.pending) await sync();
    }

    // Saves are numbered, so the next opening knows whether the draft is newer than the finished save.
    let newest = progress.order || 0;
    function finish(bytes, order) {
      return serialize(async () => {
        const slot = progress.pending ? 'successor' : 'pending';
        const current = await seal(bytes, progress.revision + Number(!!progress.pending));
        await commit({ ...progress, scene:false, order, previous:progress.current, current, [slot]:current });
      });
    }

    function snapshot(engine) {
      const bytes = new Uint8Array(size);
      bytes.set(engine.freeze());
      bytes.set(engine.battery(), 0x61000);
      return bytes;
    }

    function save(engine) {
      const bytes = snapshot(engine), order = ++newest;
      const draft = [progress.floor ? {order,floor:progress.floor} : order];
      // Chromium moves a value over 64 kB to a file, which a closing page does not finish.
      for (let i = 0; i < size; i += 60000) draft.push(bytes.slice(i, i+60000));
      store('draft', draft).catch(() => {}); // the save itself goes on and tells if it fails
      return finish(bytes, order).then(() => { sync(); });
    }

    const [first, ...parts] = await store('draft');
    const order = progress.floor ? first?.floor===progress.floor && first.order : first;
    if (order > newest) {
      const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
      if (bytes.length === size) await finish(bytes, order);
      newest = order;
    }

    async function remote() {
      const { revision, stamp, ciphertext } = await request();
      if (!Number.isSafeInteger(revision) || revision < 1) throw Error('revision');
      const record = { stamp, ciphertext, base:revision - 1 };
      return { record, snapshot:await unseal(record), revision };
    }

    function adopt(remoteSave) {
      return serialize(async () => {
        if ((progress.pending && !progress.conflict) || remoteSave.revision < progress.revision) throw Error('conflict');
        const { record, revision } = remoteSave;
        if (revision !== record.base + 1) throw Error('revision');
        await unseal(record);
        const latest = await remote();
        if (latest.revision !== revision || latest.record.stamp !== record.stamp) throw Error('conflict');
        await commit({ order:++newest, current:record, revision, floor:progress.floor, previous:progress.current,
          branch:progress.conflict ? progress.current : progress.branch });
      });
    }

    async function prepare(trade,ticket) {
      await tail;
      await sync();
      if (sending || progress.pending || progress.conflict) throw Error('pending');
      const {revision:base,current} = progress;
      const {record,snapshot:frozen} = await remote();
      if (record.base!==base-1 || record.stamp!==current.stamp) throw Error('stale');
      const bound = {trade,ticket,base,stamp:record.stamp};
      await request({...bound,action:'bind'});
      return {
        frozen,
        async register(engine) {
          const upload = await seal(snapshot(engine),base);
          await unseal(upload);
          const row = await request({...bound,action:'register'});
          if (row.outcome!=='open' || row.base!==base) throw Error('closed');
          return async () => {
            await store.upgrade();
            await store('boundary',{profile:{...profile,trade},progress:{...progress,trade,upload}});
            let status = await request({action:'stage',trade,ticket,...upload});
            const until = performance.now()+65000;
            for (let delay=400;status.outcome==='open' && performance.now()<until;delay=Math.min(5000,delay*2)) {
              await new Promise(resolve=>setTimeout(resolve,delay));
              status = await request({action:'status',trade});
            }
            if (status.outcome==='committed' && status.base===base && status.stamp===upload.stamp) {
              const floor = base+1;
              await store('boundary',{profile:{...profile,floor},progress:{current:upload,revision:floor,floor,scene:true}});
            }
          };
        },
      };
    }

    const previous = () => progress.previous && (!progress.floor || progress.previous.base>=progress.floor-1);
    return {
      save, sync, remote, adopt, prepare,
      hasPrevious:!!previous(), scene:progress.scene,
      local: () => progress.current ? unseal(progress.current) : null,
      previous: () => previous() ? unseal(progress.previous) : null,
      status: () => progress.conflict ? 'conflict' : progress.pending ? 'pending' : progress.current ? 'synced' : 'new',
    };
  }
  return { database, create, open };
})();
