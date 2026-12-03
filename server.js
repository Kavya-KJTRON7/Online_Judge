import connectDB from "./config/database.js";
import { connectRabbitMQ, startConsumer } from "./services/mq.service.js";
import app from "./src/app.js";

(async () => {
    await connectDB();
    await connectRabbitMQ();
    await startConsumer();
    
    app.listen(3000, () => {
        console.log("Server is running on port 3000");
    });
})();

