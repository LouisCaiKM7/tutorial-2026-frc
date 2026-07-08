// FRC WPILib tutorial — shared wiring hub.
//
// Picks the real TalonFX IO or the simulated IO based on RobotBase.isReal(), then
// builds the example RollerSubsystem from it. In the headless classroom container
// you always run in SIM, so RollerIOSim is what students exercise.

package frc.robot;

import edu.wpi.first.math.controller.ProfiledPIDController;
import edu.wpi.first.math.controller.SimpleMotorFeedforward;
import edu.wpi.first.math.trajectory.TrapezoidProfile;
import edu.wpi.first.wpilibj.RobotBase;
import edu.wpi.first.wpilibj2.command.Command;
import edu.wpi.first.wpilibj2.command.Commands;
import edu.wpi.first.wpilibj2.command.button.CommandXboxController;
import frc.robot.Constants.OperatorConstants;
import frc.robot.Constants.RollerConstants;
import frc.robot.subsystems.roller.RollerIO;
import frc.robot.subsystems.roller.RollerIOReal;
import frc.robot.subsystems.roller.RollerIOSim;
import frc.robot.subsystems.roller.RollerSubsystem;

public class RobotContainer {
  private final RollerSubsystem roller;
  private final CommandXboxController driverController =
      new CommandXboxController(OperatorConstants.kDriverControllerPort);

  public RobotContainer() {
    RollerIO io;
    if (RobotBase.isReal()) {
      io =
          new RollerIOReal(
              RollerConstants.kMotorId,
              RollerConstants.kCanBus,
              RollerConstants.kStatorCurrentLimitAmps,
              RollerConstants.kSupplyCurrentLimitAmps,
              RollerConstants.kInvert,
              RollerConstants.kBrake);
    } else {
      io =
          new RollerIOSim(
              RollerConstants.kSimMoiKgMetersSq,
              RollerConstants.kSimGearRatio,
              new SimpleMotorFeedforward(RollerConstants.kS, RollerConstants.kV),
              new ProfiledPIDController(
                  RollerConstants.kP,
                  RollerConstants.kI,
                  RollerConstants.kD,
                  new TrapezoidProfile.Constraints(100.0, 200.0)));
    }

    roller = new RollerSubsystem(io, "Roller");
    roller.configureGains(
        RollerConstants.kP,
        RollerConstants.kI,
        RollerConstants.kD,
        RollerConstants.kA,
        RollerConstants.kV,
        RollerConstants.kS);

    configureBindings();
  }

  private void configureBindings() {
    // Hold A to spin the roller to the demo target velocity; release to stop.
    // Watch "Roller/velocityRotPerSec" in the workbench telemetry panel.
    driverController.a().whileTrue(roller.runVelocity(RollerConstants.kTargetRps));
  }

  public Command getAutonomousCommand() {
    return Commands.print("No autonomous command configured.");
  }
}
