import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.garhwal.lights.ims',
  appName: 'Garhwal Lights IMS',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
