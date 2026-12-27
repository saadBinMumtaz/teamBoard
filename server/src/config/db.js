import mongoose from 'mongoose';

async function connectDB() {
  try {
    mongoose.set('sanitizeFilter', true);
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB connected');
  } catch (error) {
    console.log('MongoDB error: ' + error.message);
    process.exit(1);
  }
}

export default connectDB;
