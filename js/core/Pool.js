// Nesne havuzu — parçacık, mermi, altın gibi sık yaratılan nesnelerde GC baskısını önler.
// Kullanım:
//   const pool = new Pool(() => new Particle(), (p, ...args) => p.reset(...args), 256);
//   const p = pool.spawn(x, y);   // havuzdan al ve sıfırla
//   pool.update((p) => { ...; return p.alive; }); // false dönen nesne havuza iade edilir

export class Pool {
  /**
   * @param {() => object} factory       yeni nesne üretir
   * @param {(obj: object, ...args) => void} reset  nesneyi yeniden kullanım için hazırlar
   * @param {number} initialSize         önceden ayrılacak nesne sayısı
   * @param {number} maxSize             havuz bu sayının üstüne büyümez (0 = sınırsız)
   */
  constructor(factory, reset, initialSize = 32, maxSize = 0) {
    this.factory = factory;
    this.resetFn = reset;
    this.maxSize = maxSize;
    /** Aktif nesneler (sırası önemsiz, swap-remove ile silinir) */
    this.active = [];
    /** Boşta bekleyen nesneler */
    this.free = [];
    for (let i = 0; i < initialSize; i++) this.free.push(this.factory());
  }

  get size() {
    return this.active.length;
  }

  get capacity() {
    return this.active.length + this.free.length;
  }

  /** Havuzdan bir nesne alır. Kapasite doluysa en eski aktif nesneyi geri dönüştürür. */
  spawn(...args) {
    let obj;
    if (this.free.length > 0) {
      obj = this.free.pop();
    } else if (this.maxSize > 0 && this.active.length >= this.maxSize) {
      // En eski nesneyi (dizinin başı) yeniden kullan
      obj = this.active.shift();
    } else {
      obj = this.factory();
    }
    this.resetFn(obj, ...args);
    this.active.push(obj);
    return obj;
  }

  /** Belirli bir nesneyi havuza iade eder. */
  release(obj) {
    const i = this.active.indexOf(obj);
    if (i === -1) return false;
    this._removeAt(i);
    return true;
  }

  /**
   * Her aktif nesne için `fn` çağrılır; `fn` false dönerse nesne havuza iade edilir.
   * Ters sırada dolaşılır, böylece swap-remove güvenlidir.
   */
  update(fn) {
    const arr = this.active;
    for (let i = arr.length - 1; i >= 0; i--) {
      if (fn(arr[i]) === false) this._removeAt(i);
    }
  }

  forEach(fn) {
    const arr = this.active;
    for (let i = 0; i < arr.length; i++) fn(arr[i], i);
  }

  releaseAll() {
    while (this.active.length > 0) this.free.push(this.active.pop());
  }

  _removeAt(i) {
    const arr = this.active;
    const obj = arr[i];
    const last = arr.length - 1;
    if (i !== last) arr[i] = arr[last];
    arr.pop();
    this.free.push(obj);
  }
}
