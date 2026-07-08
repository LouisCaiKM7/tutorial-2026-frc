# Lesson 3 — IO / HAL Architecture

This lesson **is** the `roller/` pattern. Study why it is split the way it is:

- `RollerIO` — the interface. The subsystem depends on this and nothing else, so it can be
  unit-tested off-robot and swap hardware for a model with zero logic changes.
- `RollerIOInputs` (`@AutoLog`) — a plain struct of sensor readings. The AdvantageKit
  annotation processor generates `RollerIOInputsAutoLogged`, and `Logger.processInputs(...)`
  records every field to NetworkTables automatically (and enables deterministic replay).
- `RollerIOReal` vs `RollerIOSim` — two implementations of the same interface. `RobotContainer`
  picks one with `RobotBase.isReal()`.

**Exercise:** add a **second** IO-layered mechanism (e.g. an `intake/` with `IntakeRollerIO`,
`IntakeRollerIOReal` on a TalonFX, `IntakeRollerIOSim`, `IntakeRollerSubsystem`), mirroring
`roller/` exactly — including a beam-break/sensor field in the `@AutoLog` inputs. Then confirm
its logged inputs appear under your subsystem name in the telemetry panel.
