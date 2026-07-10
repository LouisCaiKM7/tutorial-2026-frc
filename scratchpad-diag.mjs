import { Sandbox } from "@vercel/sandbox";

const sandbox = await Sandbox.getOrCreate({
  name: "wpilib-prod-verify-01-wpilib-structure",
  image: "wpilib-lesson:latest",
  ports: [8080, 3300, 6080],
  timeout: 30 * 60 * 1000,
  resources: { vcpus: 2 },
  resume: true,
});

console.log("editor:", sandbox.domain(8080));
console.log("sim:", sandbox.domain(6080));

const ps = await sandbox.runCommand({ cmd: "bash", args: ["-c", "ps aux | grep -E 'Xvfb|x11vnc|websockify|code-server' | grep -v grep"] });
console.log("--- processes ---");
console.log(await ps.stdout());
console.log(await ps.stderr());
