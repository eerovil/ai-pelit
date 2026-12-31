'use strict';

const TaivalSaves = (() => {
  const size = 0x61000 + 0x20000;
  const random = n => crypto.getRandomValues(new Uint8Array(n));
  const id = () => Array.from(random(16), b => b.toString(16).padStart(2, '0')).join('');

  async function database() {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('taival', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('game');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
      open.onblocked = () => reject(Error('blocked'));
    });
    db.onversionchange = () => db.close();
    return (name, value) => new Promise((resolve, reject) => {
      const tx = db.transaction('game', value === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('game');
      let request;
      if (name === 'create') {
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
    if (!progress) throw Error('progress');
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
        headers:{ 'Content-Type':'application/json', Authorization:'Bearer ' + token },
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

    async function sync() {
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
      if (progress.pending) sync();
    }

    // Saves are numbered, so the next opening knows whether the draft is newer than the finished save.
    let newest = progress.order || 0;
    function finish(bytes, order) {
      return serialize(async () => {
        const slot = progress.pending ? 'successor' : 'pending';
        const current = await seal(bytes, progress.revision + Number(!!progress.pending));
        await commit({ ...progress, order, previous:progress.current, current, [slot]:current });
      });
    }

    function save(engine) {
      const bytes = new Uint8Array(size), order = ++newest, draft = [order];
      bytes.set(engine.freeze());
      bytes.set(engine.battery(), 0x61000);
      // Chromium moves a value over 64 kB to a file, which a closing page does not finish.
      for (let i = 0; i < size; i += 60000) draft.push(bytes.slice(i, i+60000));
      store('draft', draft).catch(() => {}); // the save itself goes on and tells if it fails
      return finish(bytes, order).then(() => { sync(); });
    }

    const [order, ...parts] = await store('draft');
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
        await commit({ order:++newest, current:record, revision, previous:progress.current,
          branch:progress.conflict ? progress.current : progress.branch });
      });
    }

    return {
      save, sync, remote, adopt,
      hasPrevious:!!progress.previous,
      local: () => progress.current ? unseal(progress.current) : null,
      previous: () => progress.previous ? unseal(progress.previous) : null,
      status: () => progress.conflict ? 'conflict' : progress.pending ? 'pending' : progress.current ? 'synced' : 'new',
    };
  }
  return { database, create, open };
})();
