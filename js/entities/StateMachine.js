// Genel sonlu durum makinesi.
// Durum tanımı: { enter?(owner, params, prev), update?(owner, dt), exit?(owner, next) }
// `time` geçerli durumda geçen süredir (saldırı pencereleri, kilitler vb. için).

export class StateMachine {
  /**
   * @param {object} owner
   * @param {Record<string, {enter?:Function, update?:Function, exit?:Function}>} states
   * @param {string} initial
   */
  constructor(owner, states, initial) {
    this.owner = owner;
    this.states = states;
    this.current = null;
    this.previous = null;
    this.time = 0;
    this.changedThisStep = false;
    this.history = [];      // debug için son geçişler
    if (initial) this.change(initial);
  }

  get state() {
    return this.states[this.current];
  }

  is(...names) {
    return names.includes(this.current);
  }

  change(name, params) {
    const next = this.states[name];
    if (!next) throw new Error(`StateMachine: bilinmeyen durum "${name}"`);
    const prevName = this.current;
    const prev = this.states[prevName];
    if (prev && prev.exit) prev.exit(this.owner, name);
    this.previous = prevName;
    this.current = name;
    this.time = 0;
    this.changedThisStep = true;
    this.history.push(name);
    if (this.history.length > 8) this.history.shift();
    if (next.enter) next.enter(this.owner, params, prevName);
  }

  update(dt) {
    this.changedThisStep = false;
    this.time += dt;
    const s = this.states[this.current];
    if (s && s.update) s.update(this.owner, dt);
  }
}
