import type { DossierAddress } from "./dossier-route.ts";
import { dossierTiming } from "./dossier-kinematics.ts";

const turn = Math.PI * 2;
const wrap = (index: number, count: number) => ((index % count) + count) % count;
const move = (value: number, target: number, amount: number) =>
  value + Math.sign(target - value) * Math.min(Math.abs(target - value), amount);

/** Reversible timelines. Selection retargets the current angle instead of queuing moves. */
export class DossierMotion {
  private opening = 0;
  private openingVelocity = 0;
  private reading = 0;
  private readingVelocity = 0;
  private readingContext = 0;
  private angle = 0;
  private targetAngle = 0;
  private velocity = 0;
  private dragging = false;
  private selected = 0;
  private readonly count: number;
  address: DossierAddress = { view: "overview", index: 0 };

  constructor(count: number) { this.count = count; }

  get frame() {
    return {
      opening: this.opening,
      reading: this.reading,
      readingContext: this.readingContext,
      angle: this.angle,
      selected: this.selected,
      detailSwap: 0,
    };
  }

  go(address: DossierAddress, immediate = false) {
    // Full turns are visually identical once the ring is assembled. Rebase
    // here so closing after a long drag cannot wind the fan through many turns.
    if (this.opening === 1 || this.opening === 0) {
      const revolutions = Math.round(this.angle / turn) * turn;
      this.angle -= revolutions;
      this.targetAngle -= revolutions;
    }
    const angle = -address.index * turn / this.count;
    const target = angle + Math.round((this.angle - angle) / turn) * turn;
    this.address = address;
    this.targetAngle = target;
    this.dragging = false;
    if (immediate) this.step(0, true);
  }

  drag(delta: number) {
    this.dragging = true;
    this.angle += delta;
    this.targetAngle = this.angle;
    this.velocity = 0;
  }

  release(angularVelocity: number) {
    const projected = this.angle + Math.max(-1.3, Math.min(1.3, angularVelocity * 0.13));
    const index = wrap(Math.round(-projected / (turn / this.count)), this.count);
    this.dragging = false;
    this.velocity = angularVelocity * 0.35;
    return index;
  }

  step(delta: number, reduced: boolean) {
    const dt = Math.min(0.055, Math.max(0, delta));
    const open = this.address.view === "overview" ? 0 : 1;
    const read = this.address.view === "reading" ? 1 : 0;
    if (reduced) {
      this.opening = open;
      this.reading = read;
      this.readingContext = read;
      this.angle = this.targetAngle;
      this.selected = this.address.index;
      this.velocity = this.openingVelocity = this.readingVelocity = 0;
      return this.frame;
    }
    const duration = open ? dossierTiming.opening : dossierTiming.closing;
    const direction = open || this.reading === 0 && this.readingContext === 0 ? Math.sign(open - this.opening) : 0;
    this.openingVelocity = move(this.openingVelocity, direction / duration, dt * 2.7);
    this.opening = Math.max(0, Math.min(1, this.opening + this.openingVelocity * dt));
    if (this.opening === 0 || this.opening === 1) this.openingVelocity = 0;
    // Keep ownership of the extracted sheet until it is fully back in its slot.
    // Changing the requested document never replaces a page that is in flight.
    if (this.reading === 0) this.selected = this.address.index;
    if (!this.dragging && this.reading === 0) {
      // Analytically integrated critically damped spring, safe across frame rates.
      const speed = 9.5;
      const offset = this.angle - this.targetAngle;
      const next = this.velocity + speed * offset;
      const damping = Math.exp(-speed * dt);
      this.angle = this.targetAngle + (offset + next * dt) * damping;
      this.velocity = (this.velocity - speed * next * dt) * damping;
      if (Math.abs(this.angle - this.targetAngle) < 0.0001 && Math.abs(this.velocity) < 0.001) {
        this.angle = this.targetAngle;
        this.velocity = 0;
      }
    }
    // Only draw the new sheet after the ring has presented its actual slot.
    // Reversing back to the same sheet reverses this scalar in place.
    const aligned = Math.abs(this.angle - this.targetAngle) < .003 && Math.abs(this.velocity) < .015;
    const readingTarget = read && this.selected === this.address.index && this.opening >= .999 && (this.reading > 0 || aligned) ? 1 : 0;
    if (readingTarget && this.reading === 0) { this.angle = this.targetAngle; this.velocity = 0; }
    this.readingVelocity = move(this.readingVelocity, Math.sign(readingTarget - this.reading) / dossierTiming.reading, dt * 3.8);
    this.reading = Math.max(0, Math.min(1, this.reading + this.readingVelocity * dt));
    if (this.reading === 0 || this.reading === 1) this.readingVelocity = 0;
    if (read && this.opening >= .999) this.readingContext = move(this.readingContext, 1, dt / dossierTiming.reading);
    else if (this.reading === 0) this.readingContext = move(this.readingContext, 0, dt / dossierTiming.reading);
    return this.frame;
  }
}
