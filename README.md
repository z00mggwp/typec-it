> **Note:** This project is no longer actively developed. The code and releases stay available.

# typec-it

**[Open it](https://z00mggwp.github.io/typec-it/)** · [Türkçe](https://z00mggwp.github.io/typec-it/#lang=tr)

![A parts list and wiring for a 12 V device](docs/screenshot.jpg)

You want to put a USB-C port on an old speaker, a toy, a drill or a lamp. Type in what the label says, and you get:

- **The parts:** a plain socket with resistors, a PD trigger board, a converter, or a lithium charger board
- **How strong the charger must be**, and why a 20 W one never gives 20 V
- **The wiring** and the order in which to do it
- **What kills devices:** swapped plus and minus, the missing 5.1 kΩ resistors, cells that stay in, 1 A into a tiny battery

It works for things with a power adapter, with AA or AAA cells, and with one lithium cell. For things on the wall socket it says no.

English and Turkish. No account, no tracking, nothing is sent. The link holds what you typed, so you can share a plan.

## Why not just 12 V from a trigger board?

Because USB PD requires only 5, 9, 15 and 20 V. Many chargers have no 12 V, and then your device gets 9 V or 5 V. So the plan is 15 V and a step-down converter, or a step-up converter from 5 V for small things, and it tells you when the short way works.

## The rules it uses

| | |
| --- | --- |
| Voltage | within 5 % of what the label says, 6 % at 20 V for 19 V laptops |
| Charger | the smallest size that has to offer the voltage, with 15 % room and the loss of a converter |
| Lithium | half of the capacity per hour, 1 A at most, and always a board with protection |
| AA cells | between 1.1 V and 1.6 V for each cell |

They are in [site/plan.js](site/plan.js), and [the tests](test/plan.test.js) try them for hundreds of devices.

**It is a helper, not an engineer.** It knows only what you type. Measure before you connect. If you have never soldered, do not start with a lithium battery.

## Contributing

`npm test` needs only Node.js. `npm run serve` shows the page on your computer. See [CONTRIBUTING.md](CONTRIBUTING.md). Inspired by the people who put USB-C on everything. MIT license.
