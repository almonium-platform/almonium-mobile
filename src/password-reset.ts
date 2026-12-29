export class PasswordResetCooldown {
  private pending = false;
  private readonly deadlines = new Map<string, number>();

  remaining(email: string) {
    const deadline = this.deadlines.get(email.trim().toLowerCase()) ?? 0;
    return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  }

  begin(email: string) {
    if (this.pending || !email.trim() || this.remaining(email)) return false;
    this.pending = true;
    return true;
  }

  finish(email: string, wait: boolean) {
    this.pending = false;
    if (wait) this.deadlines.set(email.trim().toLowerCase(), Date.now() + 60_000);
  }
}
