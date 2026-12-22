# Neon Pasar GP

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/arianda17/neon-pasar-gp-kart-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/arianda17/neon-pasar-gp-kart-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

Neon Pasar GP is an offline kart racer built from static files: eight karts (you plus seven AI) race three laps around a night market turned grand prix circuit — market stalls, string lights, lanterns, food carts and a ferris wheel glow in saturated indigo, magenta, cyan and amber neon.

## How to play

- Drive: arrow keys or WASD
- Drift: hold Shift while steering (charges blue -> orange sparks; release for boost)
- Use item: Space
- Mute: M
- Restart race: R
- Pause: Esc
- Mouse: menus and buttons

## Items

Pick up glowing gift crates across the track. Trailing racers get stronger items:

- Sambal Rocket: homing rocket that spins the kart ahead
- Umbrella Shield: blocks one hit
- Oil Slick: drop behind you to spin whoever crosses it
- Magnet Coin: pull toward the leader with a speed burst
- Starfruit: brief invincibility, speed and a rainbow trail

## Run it

```
node serve.ts
```
then open http://localhost:8080. No network, no build, no assets — every sprite, particle and sound is drawn or synthesized in code.
