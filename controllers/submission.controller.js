import submissionModel from "../models/submission.model.js"; // to save sumbission to db
import problemModel from "../models/problem.model.js";  //to get the prob
// import { evaluateSubmission } from "../services/judge.service.js"; //to evaluate code
import { sendToQueue } from "../services/mq.service.js";


export async function createSubmission(req, res) {
    const{problemId, language, code} = req.body;

    if (!problemId || !language || !code) {
        return res.status(400).json({message: "problemId, language, and code are required"});
    }

    const problem = await problemModel.findById(problemId);

    if (!problem) {
    return res.status(404).json({message: "Problem not found"});
    }

    // 1. Save submission in MongoDB with status "Pending"
    const submission = await submissionModel.create({
        problemId,
        userId: req.user?.id || req.body.userId,
        language,
        code,
        verdict: "Pending",
        executionTime: 0,
        testCasesPassed: 0,
        totalTestCases: problem.testcases.length
    });

    // 2. Push job into RabbitMQ
    await sendToQueue({ submissionId: submission._id });

    // 3. Respond immediately to user
    res.status(201).json({
        message: "Submission received and queued",
        submission
    });

}

// GET /api/submissions/:id
export async function getSubmissionById(req, res) {
    const { id } = req.params;

    const submission = await submissionModel.findById(id);
    if (!submission) {
        return res.status(404).json({ message: "Submission not found" });
    }

    res.status(200).json({ submission });
}
