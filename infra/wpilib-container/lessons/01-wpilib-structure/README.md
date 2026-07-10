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

**Run it:** in the terminal, `./gradlew simulateJava`. **Don't** use the Command Palette's
**WPILib: Simulate Robot Code** button — it runs a Debug build variant that AdvantageKit
doesn't support on desktop and will crash the simulation a few seconds in. `simulateJava`
(no suffix) runs the Release build, which is what you want and is fully stable. Enable
Teleop, hold controller **A**, and watch `Roller/velocityRotPerSec` in the Simulation tab,
or stream via HALSimWS (port 3300).

Your Lesson 1 practice: trace how `Main -> Robot -> RobotContainer -> Subsystem` fit together,
and add a second mechanism following the same `roller/` file layout.
