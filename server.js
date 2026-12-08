//require is a built-in NodeJS function to import modules
//config() loads the variables from .env into process.env
require('dotenv').config(); 
const express = require('express'); //imports Express framework
const chalk = require('chalk');
const path = require('path');
const cors = require('cors');
const { MongoClient, ObjectId } = require('mongodb');

const app = express(); //creates Express application. app configures the server
const PORT = 3000;

const uri = process.env.MONGODB_URI; //Retrieves the connection string from Atlas
const client = new MongoClient(uri); //Create new MongoDB client

let db; //intend to assign the database connection to the variable later

//Middleware
app.use(cors()); //Frontend and backend are hosted separately. CORS allows the frontend to freely communicate with the backend

//built-in express middleware that parses incoming JSON data from the frontend
//makes it accessible through req.body
//needs to convert JSON into a JS object
app.use(express.json()); 


//Logger Middleware
//records information about every incoming request to the backend
//app.use() registers the middleware
app.use((req, res, next) =>{
    //Date.now() gets current time in milliseconds
    //new Date() converts it into a Date object
    //.toString() converts it into readable text
    //req.time stores this time as a custom property on the request object
    req.time = new Date(Date.now()).toString();

    console.log(`${chalk.yellow.bgBlack(req.method)}, ${chalk.red.bgBlack(req.hostname)}, ${req.path}, ${chalk.blueBright.bgBlack(req.time)}`);
    next();
});


//Static Images Middleware
//checks if the requested URL matches a file in the backend's static folder.

//express.static() automatically serves static files such as images, CSS and JS files
//dirname is the directory where the current backend file is located
//path.join() combines these into one valid file path
//Express automatically checks whether the requested file exists and sends it if found
app.use(express.static(path.join(__dirname, "static")));


//Retrieves lesson information from MongoDB
//Search lessons
app.get('/lessons', async (req, res, next) => {
    try { //contains code that might produce an error
        const lessons = db.collection('lessons'); //stores a reference to the lessons collection
        
        const search = req.query.search || ''; //retrieves search value from the URL

        let query = {}; //empty query object. retrieve all documents without filtering

        if (search) { //if user has entered something in the search bar, MongoDB will filter the results
            query = {
                $or: [ //atleast one of the specified conditions must match
                    {subject: {$regex: search, $options: 'i'}}, //regex searches for text that contains a particular pattern
                    {location: { $regex: search, $options: 'i' }}, //$options: makes search case-insensitive
                    {$expr: {
                        $regexMatch: { //checks whether the string matches the search text
                            input: {$toString: "$availableSpace"}, //converts number to string. regex searches work with strings
                            regex: search,
                            options: 'i'
                        }
                    }}
                ]}
        }

        //finds documents that match the query
        //.toArray() converts the returned documents into a JS array
        //find returns a cursor (pointer that allows MongoDB to retrieve matching documents)
        const results = await lessons.find(query).toArray(); 
        res.send(results);
    } 
    catch (err) { //passes errors to error-handling middleware
        next(err);
    }
});


//Receives enrolment number from lesson id
//Calculates how many students are currently enrolled in a particular lesson
app.get("/enrolment/:lessonid", async (req, res, next) => {
    try{
        const lessons = db.collection('lessons'); //stores a reference to the lessons collection

        //req.params.lessonid retrieves the lesson ID from the URL
        //Number converts it from string to a number
        //findOne() finds the first document matching the condition
        const lesson = await lessons.findOne({id: Number(req.params.lessonid)});

        if(!lesson){
            return res.status(404).send({msg: 'Lesson not found'});
        }

        //calculates how many spaces have been taken
        const enrolment = lesson.totalSpace - lesson.availableSpace;

        //sends the lesson ID and calculated enrolment number back to the frontend
        res.send({lessonid: lesson.id, enrolment: enrolment});
    }
    catch(err) {
        next(err)
    }
})


//Retrives all teachers and their information from MongoDB
app.get("/teachers", async (req, res, next) => {
    try{
        const teacherCollection = db.collection('teachers'); //store a reference to the teachers collection
        
        //find() retrieves all documents
        //.toArray() converts the result into a JavaScript array
        const teachers = await teacherCollection.find().toArray();

        //sends information to the frontend
        res.send(teachers)
    } 
    catch (err){ //passes any errors to the error-handling middleware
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

        //req.body contains the order information sent by the frontend
        //insertOne() inserts one document into MongoDB
        const result = orderCollection.insertOne(req.body);

        //sends a success message to the frontend
        //returns the automatically generated MongoDB ID of the inserted document
        res.send({msg: 'success', insertedId: result.insertedId});
    } catch (err) {
        next(err);
    }
});


//Update existing lesson information in the database
app.put('/lessons/:id', async (req, res, next) => {
    try {
        //checks whether the ID has a valid MongoDB ObjectId format
        if (!ObjectId.isValid(req.params.id)) {
            return res.status(400).send({msg: 'Invalid ObjectId'});
        }

        const result = await db.collection('lessons').updateOne(
            //specific which lesson to update
            //converts the URL id into MongoDB's ObjectId format
            {_id: new ObjectId(req.params.id)}, 

            //$set updates the specified fields without replacing the entire document
            //req.body contains information sent by the frontend
            {$set: req.body}
        );

        //ternary operator to check the number of documents that matched the ID we searched for
        //matchedCount comes from the result object returned by MongoDB's updateOne() method
        res.send(result.matchedCount === 1 ? {msg: 'success'} : {msg: 'error'});
    } catch (err) {
        next(err);
    }
});



//Error Handler Middleware
//server error
//triggered when an earlier route or middleware passes an error using next(err)
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).send({msg: 'Server error'});
});

//runs when a request has not been handled by any previous middleware or route
app.use(function(req, res) {
    res.status(404);
    res.send("File not found!");
});



//Starting the server
async function startServer() {
    try { //contains code that might produce an error
        
        //connects to MongoDB
        //await because we need to connect to MongoDB before starting the server so that the routes can access the database
        await client.connect(); 
        console.log('Connected successfully to MongoDB');
        
        db = client.db('webstore'); //stores the webstore database 

        //app.listen() starts the Express server and listens for incoming requests
        //0.0.0.0 allows the server to accept connections from external networks
        app.listen(PORT, '0.0.0.0', () => {
            console.log(chalk.green.bold(`Server is running on ${PORT}`));
        });
    } 
    catch (err) {
        console.error('Failed to start server:', err);
    }
}

startServer();