# Quillhaven Basin gates

Quillhaven Basin is a small tidal harbour with three motor gates: a storm gate towards the sea, a
sluice that lets the basin out at low tide, and a flush gate that rinses the silt off the sill with
river water. Two controllers stand in two huts on either side of the basin. One leads and moves the
gates, the other follows and is ready to take over.

This repository holds the controller, the logic of the drive cabinet and a simulator of the whole
harbour. The wiring to the real bus and the real line is in a package of the plant. Everything is
plain Node without dependencies.

- `npm test` runs every test.
- `npm run sim` runs the simulator: both controllers, the water, the motors, and everything that
  can go wrong. A failure prints its seed.

Start with the decision records in `docs/`, then `src/controller/leader.js`.
