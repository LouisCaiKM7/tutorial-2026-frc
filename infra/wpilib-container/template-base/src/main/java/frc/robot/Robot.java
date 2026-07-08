// FRC WPILib tutorial — shared Robot entry point.
//
// Uses AdvantageKit's LoggedRobot (team 6941 house style). LoggedRobot drives the
// deterministic input-replay lifecycle; subsystems log their IO inputs via
// Logger.processInputs (see subsystems/roller/*). Command scheduling is unchanged
// from a normal command-based TimedRobot.

package frc.robot;

import edu.wpi.first.wpilibj.DriverStation;
import edu.wpi.first.wpilibj2.command.Command;
import edu.wpi.first.wpilibj2.command.CommandScheduler;
import org.littletonrobotics.junction.LoggedRobot;
import org.littletonrobotics.junction.Logger;
import org.littletonrobotics.junction.networktables.NT4Publisher;

public class Robot extends LoggedRobot {
  private Command autonomousCommand;
  private RobotContainer robotContainer;

  @Override
  public void robotInit() {
    // --- AdvantageKit logger init ---
    Logger.recordMetadata("Project", "frc-wpilib-tutorial");
    Logger.recordMetadata("RuntimeMode", isReal() ? "REAL" : "SIM");
    // Publish logged values to NetworkTables (visible in the workbench telemetry
    // panel / AdvantageScope). No on-disk WPILOG writer here — the classroom
    // container is ephemeral and we don't want logs filling its filesystem.
    Logger.addDataReceiver(new NT4Publisher());
    Logger.start();

    DriverStation.silenceJoystickConnectionWarning(true);
    robotContainer = new RobotContainer();
  }

  @Override
  public void robotPeriodic() {
    // Polls buttons, schedules/cancels commands, runs subsystem periodic() (where
    // each subsystem calls io.updateInputs(...) + Logger.processInputs(...)).
    CommandScheduler.getInstance().run();
  }

  @Override
  public void disabledInit() {}

  @Override
  public void disabledPeriodic() {}

  @Override
  public void autonomousInit() {
    autonomousCommand = robotContainer.getAutonomousCommand();
    if (autonomousCommand != null) {
      autonomousCommand.schedule();
    }
  }

  @Override
  public void autonomousPeriodic() {}

  @Override
  public void teleopInit() {
    if (autonomousCommand != null) {
      autonomousCommand.cancel();
    }
  }

  @Override
  public void teleopPeriodic() {}

  @Override
  public void testInit() {
    CommandScheduler.getInstance().cancelAll();
  }

  @Override
  public void testPeriodic() {}

  @Override
  public void simulationInit() {}

  @Override
  public void simulationPeriodic() {}
}
