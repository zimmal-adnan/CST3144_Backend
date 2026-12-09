
require('dotenv').config(); 
const express = require('express'); 
const chalk = require('chalk');
const path = require('path');
const cors = require('cors');
const { MongoClient, ObjectId } = require('mongodb');

const app = express(); 
const PORT = 3000;

const uri = process.env.MONGODB_URI; //Retrieves the connection string from Atlas
const client = new MongoClient(uri); 

let db; 

//Middleware
app.use(cors()); 
app.use(express.json()); 


//Logger Middleware
app.use((req, res, next) =>{
   
    //Custom time property
    req.time = new Date(Date.now()).toString();

    console.log(`${chalk.yellow.bgBlack(req.method)}, ${chalk.red.bgBlack(req.hostname)}, ${req.path}, ${chalk.blueBright.bgBlack(req.time)}`);
    next();
});


//Static Images Middleware
app.use(express.static(path.join(__dirname, "static")));


//Retrieves all lessons information from MongoDB
//Search for lessons
app.get('/lessons', async (req, res, next) => {
    try { 
        const lessons = db.collection('lessons'); 
        const search = req.query.search || '';

        let query = {}; 

        //filter the search results
        if (search) { 
            query = {
                $or: [
                    {subject: {$regex: search, $options: 'i'}}, 
                    {location: { $regex: search, $options: 'i' }}, 
                    {$expr: {
                        $regexMatch: { //checks whether the string matches the search text
                            input: {$toString: "$availableSpace"}, //converts number to string
                            regex: search,
                            options: 'i'
                        }
                    }}
                ]}
        }

        const results = await lessons.find(query).toArray(); 
        res.send(results);
    } 
    catch (err) { 
        next(err); //passes errors to error-handling middleware
    }
});


//Receives enrolment number from lesson id
//Calculates how many students are currently enrolled in a particular lesson
app.get("/enrolment/:lessonid", async (req, res, next) => {
    try{
        const lessons = db.collection('lessons'); 
        const lesson = await lessons.findOne({id: Number(req.params.lessonid)});

        if(!lesson){
            return res.status(404).send({msg: 'Lesson not found'});
        }

        //calculates how many spaces have been taken
        const enrolment = lesson.totalSpace - lesson.availableSpace;
        res.send({lessonid: lesson.id, enrolment: enrolment});
    }
    catch(err) {
        next(err)
    }
})


//Retrives all teachers and their information from MongoDB
app.get("/teachers", async (req, res, next) => {
    try{
        const teacherCollection = db.collection('teachers');
    
        const teachers = await teacherCollection.find().toArray();

        res.send(teachers)
    } 
    catch (err){ 
        next(err);
    }
})


//Retrieve all lessons taught by a specific teacher
app.get("/teachers/:teacherId/lessons", async (req, res, next) => {
    try{
        const lessonCollection = db.collection('lessons'); 

        //find all lessons with that particular teacher
        const lessons = await lessonCollection.find({teacherId: Number(req.params.teacherId)}).toArray();
        res.send(lessons)
    }
    catch(err){
        next(err);
    }
})


//Receives order information from the frontend and inserts to the collection
app.post('/orders', async (req, res, next) => {
    try {
        const orderCollection = await db.collection('order');
        const result = orderCollection.insertOne(req.body);

        res.send({msg: 'success', insertedId: result.insertedId});
    } catch (err) {
        next(err);
    }
});


//Update existing lesson information
app.put('/lessons/:id', async (req, res, next) => {
    try {
        if (!ObjectId.isValid(req.params.id)) {
            return res.status(400).send({msg: 'Invalid ObjectId'});
        }

        const result = await db.collection('lessons').updateOne(
            {_id: new ObjectId(req.params.id)}, //Lesson to update
            {$set: req.body} //Update specified field
        );

        //Check the number of documents that matched the ID we searched for
        res.send(result.matchedCount === 1 ? {msg: 'success'} : {msg: 'error'});
    } catch (err) {
        next(err);
    }
});



//Error Handler Middleware
//Server error
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).send({msg: 'Server error'});
});

//Request error
app.use(function(req, res) {
    res.status(404);
    res.send("File not found!");
});


//Starting the server
async function startServer() {
    try { 
        
        //Connect to MongoDB
        await client.connect(); 
        console.log('Connected successfully to MongoDB');
        
        db = client.db('webstore'); 

        //Listens for incoming requests
        app.listen(PORT, '0.0.0.0', () => {
            console.log(chalk.green.bold(`Server is running on ${PORT}`));
        });
    } 
    catch (err) {
        console.error('Failed to start server:', err);
    }
}

startServer();