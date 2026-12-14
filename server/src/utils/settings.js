import Setting from '../models/Setting.js';

// Reads one setting. Returns defaultValue if it is not saved yet.
export async function getSetting(key, defaultValue) {
  try {
    const setting = await Setting.findOne({ key });
    if (setting && setting.value !== undefined && setting.value !== null) {
      return setting.value;
    }
    return defaultValue;
  } catch (error) {
    return defaultValue;
  }
}
