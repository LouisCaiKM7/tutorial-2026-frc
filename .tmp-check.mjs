import { Sandbox } from "@vercel/sandbox";

const sandbox = await Sandbox.getOrCreate({
  name: "wpilib-prod-verify-01-wpilib-structure",
  image: "wpilib-lesson:latest",
  ports: [8080, 3300, 6080],
  timeout: 30 * 60 * 1000,
  resources: { vcpus: 2 },
  resume: true,
});

const r = await sandbox.runCommand({ cmd: "bash", args: ["-c", "tail -60 /home/coder/sim.log"] });
console.log(await r.stdout());
