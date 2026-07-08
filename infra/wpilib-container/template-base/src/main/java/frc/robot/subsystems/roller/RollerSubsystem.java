// FRC WPILib tutorial — the SUBSYSTEM half of the IO pattern.
//
// Note it holds a RollerIO (not a TalonFX): it has no idea whether it is driving
// real hardware or a simulation. Each periodic() it pulls fresh inputs and logs
// them via AdvantageKit. Control methods just delegate to the IO layer.

package frc.robot.subsystems.roller;

import edu.wpi.first.wpilibj2.command.Command;
import edu.wpi.first.wpilibj2.command.Commands;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import org.littletonrobotics.junction.Logger;

public class RollerSubsystem extends SubsystemBase {
  protected final RollerIO io;
  protected final RollerIOInputsAutoLogged inputs = new RollerIOInputsAutoLogged();
  private final String name;

  public RollerSubsystem(RollerIO io, String name) {
    this.io = io;
    this.name = name;
  }

  /** Apply closed-loop velocity gains (kP..kS) to the underlying controller. */
  public void configureGains(double kp, double ki, double kd, double ka, double kv, double ks) {
    io.updateConfigs(kp, ki, kd, ka, kv, ks);
  }

  public void setVelocity(double velocityRps) {
    io.setVelocity(velocityRps);
  }

  public void setVoltage(double volts) {
    io.setVoltage(volts);
  }

  public void stop() {
    io.stop();
  }

  public double getVelocityRps() {
    return inputs.velocityRotPerSec;
  }

  /** Command: hold the given velocity while scheduled, stop on end. */
  public Command runVelocity(double velocityRps) {
    return Commands.startEnd(() -> setVelocity(velocityRps), this::stop, this);
  }

  @Override
  public void periodic() {
    io.updateInputs(inputs);
    Logger.processInputs(name, inputs);
  }
}
