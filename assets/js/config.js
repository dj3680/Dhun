// Dhun configuration.
// Leave BACKEND_URL empty for the trial (demo mode: codes are stored on this
// device only). When the Apps Script backend (see backend/Code.gs) is deployed,
// paste its Web App URL here — then codes, sessions and the admin panel work
// across all devices for real.
window.DHUN_CONFIG = {
  BACKEND_URL: 'https://script.google.com/macros/s/AKfycby1GUkxuqOqCcfBz9I2Nosv2WrPpZrTHMa_UFltgSyBbS8MUYyUrwD-0hpN6ruG9IkdXA/exec',
  APP_NAME: 'Dhun',
  ADMIN_ID: '9588293680',
  // Asked in the app before a Dhun ID is created or deleted.
  // NOTE: in this public trial build the password lives in the app code —
  // real protection comes from the backend check in backend/Code.gs once connected.
  ADMIN_PASSWORD: '@9588293Dinesh'
};
