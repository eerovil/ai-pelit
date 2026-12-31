// The map supplies the two authenticated heads. Only the database decides the outcome.
export async function tradeSave(body, verifier, db, town, origin, digest, validSnapshot, json, fail) {
  const { action, trade, profile, build, ticket, stamp, base, ciphertext } = body;
  const key = x => typeof x==='string' && /^[a-f0-9]{32}$/.test(x);
  const binding = action==='bind' || action==='register';
  if (!['bind','register','stage','status','cancel','history'].includes(action) ||
      (action!=='history' && !key(trade)) || ((binding || action==='stage') && !key(ticket)) ||
      (action==='stage' && !validSnapshot())) return fail(400,'trade');
  const sql = (query,...args) => db.prepare(query).bind(...args);
  const internal = (path,data) => town.fetch(new Request(origin+'/taival/'+path,{
    method:'POST',body:JSON.stringify(data),
  }));
  if (!(await internal('budget',{action})).ok) return fail(503,'busy');
  const head = await sql('SELECT revision,stamp FROM taival WHERE profile=? AND verifier=? AND build=?',
    profile,verifier,build).first();
  if (!head) return fail(403,'profile');
  if (action==='history') {
    const [active,latest] = await db.batch([
      sql("SELECT trade FROM taival_trades WHERE profile=? AND outcome='open'",profile),
      sql("SELECT outcome,base,stamp FROM taival_trades WHERE profile=? AND outcome='committed' ORDER BY base DESC LIMIT 1",profile),
    ]);
    return json({active:active.results[0]?.trade,latest:latest.results[0]});
  }
  const ops = [];
  let hash;
  if (binding) {
    if (head.revision!==base || head.stamp!==stamp) return fail(409,'save');
    const reply = await internal('pair',{action,trade,ticket,profile,base,stamp});
    if (!reply.ok) return fail(409,'pair');
    if (action==='bind') return json({bound:true});
    const [a,b] = await reply.json();
    if (a.profile===b.profile || ![a,b].some(s=>s.profile===profile && s.ticket===ticket)) return fail(409,'same profile');
    ops.push(sql(`UPDATE taival_trades SET outcome='cancelled', ciphertext=NULL WHERE trade IN
      (SELECT trade FROM taival_trades WHERE outcome='open' AND deadline<=unixepoch() LIMIT 4)`));
    ops.push(sql(`INSERT INTO taival_trades(trade,profile,base,original,ticket,deadline)
      SELECT ?,profile,revision,stamp,CASE profile WHEN ? THEN ? ELSE ? END,unixepoch()+60 FROM taival
      WHERE ((profile=? AND revision=? AND stamp=?) OR (profile=? AND revision=? AND stamp=?))
        AND NOT EXISTS (SELECT 1 FROM taival_trades WHERE trade=?)
        AND (SELECT count(*) FROM taival WHERE (profile=? AND revision=? AND stamp=?)
          OR (profile=? AND revision=? AND stamp=?))=2`,
      trade,a.profile,await digest(a.ticket),await digest(b.ticket),
      a.profile,a.base,a.stamp,b.profile,b.base,b.stamp,trade,
      a.profile,a.base,a.stamp,b.profile,b.base,b.stamp));
  }
  const mine = `SELECT outcome,stamp,base,digest,deadline FROM taival_trades WHERE trade=? AND profile=?`;
  if (!binding) {
    const row = action==='stage'
      ? await sql(mine+' AND ticket=?',trade,profile,await digest(ticket)).first()
      : await sql(mine,trade,profile).first();
    if (!row) return fail(404,'unknown');
    if (action==='status' && row.outcome==='open' && row.deadline*1000>Date.now()) return json(row);
    ops.push(sql(`UPDATE taival_trades SET outcome='cancelled',ciphertext=NULL
      WHERE trade=? AND outcome='open' AND (? OR deadline<=unixepoch() OR EXISTS (
        SELECT 1 FROM taival_trades s JOIN taival t USING(profile)
        WHERE s.trade=? AND (t.revision<>s.base OR t.stamp<>s.original)))`,trade,Number(action==='cancel'),trade));
    if (action==='stage') {
      hash = await digest(JSON.stringify([build,base,ciphertext]));
      if (row.base!==base || row.stamp && (row.stamp!==stamp || row.digest!==hash)) return fail(409,'stage');
      ops.push(sql(`UPDATE taival_trades SET stamp=?,digest=?,ciphertext=?
        WHERE trade=? AND profile=? AND outcome='open' AND stamp IS NULL AND deadline>unixepoch()
        AND NOT EXISTS (SELECT 1 FROM taival_receipts WHERE profile=? AND stamp=?)`,
        stamp,hash,ciphertext,trade,profile,profile,stamp));
    }
  }
  const result = await db.batch([...ops,sql(mine,trade,profile)]);
  const row = result.at(-1).results[0];
  if (!row || hash && row.outcome!=='cancelled' && (row.digest!==hash || row.stamp!==stamp)) return fail(409,'save');
  return json(row);
}
