import { Sandbox } from "@vercel/sandbox";

const sandbox = await Sandbox.getOrCreate({
  name: "wpilib-prod-verify-01-wpilib-structure",
  image: "wpilib-lesson:latest",
  ports: [8080, 3300, 6080],
  timeout: 30 * 60 * 1000,
  resources: { vcpus: 2 },
  resume: true,
});

await sandbox.runCommand({
  cmd: "bash",
  args: ["-c", "cd /home/coder/lessons/01-wpilib-structure && DISPLAY=:99 LIBGL_ALWAYS_SOFTWARE=1 ./gradlew simulateJavaDebug --no-daemon --console=plain > /home/coder/sim.log 2>&1"],
  detached: true,
});
console.log("launched simulateJavaDebug, waiting...");
