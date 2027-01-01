/** @type {import('next').NextConfig} */
export default {
  // Addresses of the first version
  async redirects() {
    return [
      { source: "/:old(dashboard|onboarding|history|profile)", destination: "/", permanent: false },
      { source: "/portfolio", destination: "/saving", permanent: false },
      { source: "/recommendation", destination: "/ahead", permanent: false },
    ]
  },
}
