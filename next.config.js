/** @type {import("next").NextConfig} */
const config = {
  // Stops `next dev` from writing an AGENTS.md into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async redirects() {
    return [
      {
        source: "/play",
        destination: "/daily",
        permanent: false,
      },
      {
        source: "/art/:id",
        destination: "/?path=:id",
        permanent: false,
      },
    ];
  },
};

export default config;
