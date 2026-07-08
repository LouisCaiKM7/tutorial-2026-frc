# Lesson 1 — General Structure of WPILib Code

Pre-opened, cache-warmed WPILib Java project. House style = **team 6941**: command-based,
**CTRE Phoenix 6 (TalonFX)**, **AdvantageKit `@AutoLog` IO layering**.

Read these first — they are the shape every subsystem in this course follows:

- `src/main/java/frc/robot/Robot.java` — an AdvantageKit `LoggedRobot`.
- `src/main/java/frc/robot/RobotContainer.java` — wiring hub; picks real vs. sim IO.
- `src/main/java/frc/robot/subsystems/roller/` — the canonical IO pattern:
  - `RollerIO.java` — the hardware **abstraction** (`@AutoLog` inputs + methods).
  - `RollerIOReal.java` — **real** hardware: a TalonFX.
  - `RollerIOSim.java` — **simulated** hardware: a `DCMotorSim`.
  - `RollerSubsystem.java` — talks only to `RollerIO`, logs inputs each `periodic()`.

**Run it:** Command Palette -> **WPILib: Simulate Robot Code** (or `./gradlew simulateJava`).
Enable Teleop, hold controller **A**, and watch `Roller/velocityRotPerSec` stream in the
workbench telemetry panel (HALSimWS, port 3300).

Your Lesson 1 practice: trace how `Main -> Robot -> RobotContainer -> Subsystem` fit together,
and add a second mechanism following the same `roller/` file layout.
