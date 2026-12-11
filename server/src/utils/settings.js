
import Setting from '../models/Setting.js';

export async function getSetting(key, defaultValue) {
  const setting = await Setting.findOne({ key });

  return setting ? setting.value : defaultValue;
}
