import { cli } from "./cli";

const main = async () => {
  await cli(process.argv.slice(2));
};

main().catch(console.error);
