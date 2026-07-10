# Lesson 2 — Closed-Loop Control

Same TalonFX + AdvantageKit base as every lesson. The `roller/` subsystem is your
closed-loop vehicle:

- `RollerIOReal` runs the loop **on the TalonFX** via `VelocityVoltage` + `Slot0Configs`
  (`updateConfigs(kP, kI, kD, kA, kV, kS)`).
- `RollerIOSim` runs the loop **in code** via `SimpleMotorFeedforward` + `ProfiledPIDController`
  against a `DCMotorSim`.

**Exercise:** hold **A** to command `RollerConstants.kTargetRps`, then tune `kP`/`kV` (in
`Constants.java` -> `RollerConstants`, or live via NetworkTables) until
`Roller/velocityRotPerSec` reaches and holds the target within ~0.5 s without oscillation.
A flat line at the target from the first instant means `kP`/`kV` are still 0 — a real loop
visibly ramps up first.

Run: `./gradlew simulateJava` in the terminal (not the Command Palette's "WPILib: Simulate
Robot Code" button — see Lesson 1's README for why), watch `Roller/velocityRotPerSec` in
the Simulation tab.
