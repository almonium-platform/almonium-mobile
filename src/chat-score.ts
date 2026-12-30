/** A win can be shared or decided by a duel. The server names the winners, levels only order the display. */
export function scoreboard(players: {seat: number; username: string}[], result: {winners: number[]; levels?: number[]}) {
  return players.map(player => ({
    name: player.username, winner: result.winners.includes(player.seat), level: result.levels?.[player.seat],
  })).sort((a, b) => Number(b.winner) - Number(a.winner) || (b.level ?? 0) - (a.level ?? 0));
}
