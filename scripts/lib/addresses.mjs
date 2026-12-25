import { networkInterfaces } from "node:os";

/** This computer's own addresses, so that a phone on the same network can use the development server. */
export const ownAddresses = () =>
  Object.values(networkInterfaces()).flatMap((found) =>
    (found ?? []).filter(({ family, internal }) => family === "IPv4" && !internal).map(({ address }) => address),
  );
