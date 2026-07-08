# Lesson 4 — Autonomous & Path Planning

Same TalonFX + AdvantageKit base. Autonomous is wired through
`RobotContainer.getAutonomousCommand()` (currently a placeholder `Commands.print(...)`).

**Exercise:** build an autonomous routine as a command group. Sequence commands against the
`roller/` mechanism (and any drivetrain you add following the same IO pattern —
`DriveIO` / `DriveIOReal` on TalonFX / `DriveIOSim`), then return it from
`getAutonomousCommand()`. Enable **Autonomous** in the workbench and confirm the sequence runs.

> Note: full trajectory following in team 6941's real robot uses a swerve drive plus PathPlanner
> (a third-party vendordep). This template ships the IO scaffolding and command-group structure;
> adding the PathPlanner vendordep + a swerve `DriveIO` is the stretch goal — see
> `infra/wpilib-container/README.md` for what is and isn't pre-baked.
