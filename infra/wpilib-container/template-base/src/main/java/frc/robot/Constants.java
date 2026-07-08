// FRC WPILib tutorial — shared constants for the lesson template.

package frc.robot;

public final class Constants {
  private Constants() {}

  public static final class OperatorConstants {
    public static final int kDriverControllerPort = 0;
  }

  public static final class RollerConstants {
    /** CAN id of the example roller TalonFX. */
    public static final int kMotorId = 20;
    /** CAN bus name ("rio" for the roboRIO bus, or a CANivore bus name). */
    public static final String kCanBus = "rio";
    public static final int kStatorCurrentLimitAmps = 40;
    public static final int kSupplyCurrentLimitAmps = 30;
    public static final boolean kInvert = false;
    public static final boolean kBrake = false;

    // Simulation model parameters (Kraken X60 driving a light roller).
    public static final double kSimMoiKgMetersSq = 0.001;
    public static final double kSimGearRatio = 1.0;

    // Starting closed-loop velocity gains. Tune kP/kV live for Lesson 2.
    public static final double kP = 0.1;
    public static final double kI = 0.0;
    public static final double kD = 0.0;
    public static final double kA = 0.0;
    public static final double kV = 0.12;
    public static final double kS = 0.0;

    /** Demo target velocity (rotations per second). */
    public static final double kTargetRps = 40.0;
  }
}
