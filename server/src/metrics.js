const all = [];
const make = (name, type, help) => { const m = { name, type, help, v: 0, add(n) { this.v += n; } }; all.push(m); return m; };
export const rooms = make('afterglow_rooms', 'gauge', 'Open rooms');
export const players = make('afterglow_players', 'gauge', 'Players in rooms');
export const races = make('afterglow_races_total', 'counter', 'Races started');
export const rejected = make('afterglow_rejected_moves_total', 'counter', 'Impossible car moves dropped');
export const text = () => all.map(m => `# HELP ${m.name} ${m.help}\n# TYPE ${m.name} ${m.type}\n${m.name} ${m.v}\n`).join('') + `# TYPE process_resident_memory_bytes gauge\nprocess_resident_memory_bytes ${process.memoryUsage().rss}\n`;
