# Use Node.js 18 Alpine (small image)
FROM node:18-alpine

# Create app directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install --production

# Create data directory for SQLite (persistent storage)
RUN mkdir -p /app/data

# Copy app source
COPY . .

# Expose port
EXPOSE 3000

# Create volume for persistent data
VOLUME ["/app/data"]

# Start the app
CMD ["npm", "start"]
