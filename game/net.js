// Connects the game to the Colyseus server. It offers the same calls the game already uses inside Claude
// (peers, presence, onPeers, leave), so the race code is the same in both places.
window.AG_ONLINE = () => {
  const url = window.AFTERGLOW_SERVER || location.origin.replace(/^http/, 'ws');
  const client = new Colyseus.Client(url), none = () => Promise.resolve();
  const wrap = room => {
    room.reconnection.minUptime = 0; // phones drop early too
    const P = {}, fs = [], errs = [];
    let snap = [], queued = false, wait = 0, note = '', gone = false;
    const put = (id, patch) => { const v = { ...P[id]?.presence }; for (const k in patch) patch[k] === null ? delete v[k] : (v[k] = patch[k]); P[id] = { peer: id, sameTab: id === room.sessionId, isMe: id === room.sessionId, kind: 'viewer', presence: v }; };
    const fire = () => { snap = Object.values(P); if (!queued) { queued = true; setTimeout(() => { queued = false; fs.forEach(f => f({ peers: snap })); }, 0); } };
    room.onMessage('all', m => { for (const id in P) delete P[id]; for (const id in m.players) put(id, m.players[id]); wait = m.wait; fire(); });
    room.onMessage('u', m => { for (const id in m) put(id, m[id]); fire(); });
    room.onMessage('bye', id => { delete P[id]; fire(); });
    room.onMessage('wait', n => { wait = n; fire(); });
    room.onMessage('note', t => { note = t; fire(); });
    // The server starts races. The game reads the start from the host's entry.
    room.onMessage('go', g => { const h = snap.concat().sort((a, b) => a.presence.j - b.presence.j)[0]; if (h) { put(h.peer, { g }); fire(); } });
    room.onLeave(code => { if (gone) return; errs.forEach(f => f({ code })); });
    room.onError(() => {});
    return {
      name: 'ag-' + room.roomId, code: room.roomId, get wait() { return wait; }, get note() { return note; },
      peers: () => snap, connected: () => room.connection.isOpen,
      presence: async p => { const { g, j, ...rest } = p; if (Object.keys(rest).length && room.connection.isOpen) room.send('p', rest); },
      start: o => room.send('start', o),
      onPeers: (f, e) => { fs.push(f); if (e) errs.push(e); fire(); return () => fs.splice(fs.indexOf(f), 1); },
      leave: async () => { gone = true; await room.leave(); },
    };
  };
  return Promise.resolve({
    codes: true, peers: () => [], presence: none, onPeers: () => () => {},
    create: o => client.create('race', { ...o, quick: false }).then(wrap),
    quick: o => client.joinOrCreate('race', { ...o, quick: true }).then(wrap),
    join: (name, o) => client.joinById(name.replace('ag-', ''), o).then(wrap),
  });
};
