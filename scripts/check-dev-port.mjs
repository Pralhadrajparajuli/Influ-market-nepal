import { createServer } from "node:net";

const port = 3000;
const server = createServer();

server.once("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${port} is already in use. Stop the other process before starting Influ Market.`);
  } else {
    console.error(`Unable to check port ${port}: ${error.message}`);
  }
  process.exitCode = 1;
});

server.listen(port, () => {
  server.close((error) => {
    if (error) {
      console.error(`Unable to release port ${port}: ${error.message}`);
      process.exitCode = 1;
    }
  });
});
