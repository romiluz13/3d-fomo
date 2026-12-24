export class Spring {
  constructor(value, stiffness = 170, damping = 14) {
    this.x = this.target = value;
    this.v = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  step(dt, snap) {
    if (snap) {
      this.v = 0;
      return (this.x = this.target);
    }
    for (let left = dt; left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      this.v += ((this.target - this.x) * this.stiffness - this.v * this.damping) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}
