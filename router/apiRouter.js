const express = require('express');
const { ObjectId } = require('mongodb');
const router = express.Router();

let db;

//Search and retrieve lesson information from the database
router.get('/lessons', async (req, res, next) => {
    try {
        const lessons = db.collection('lessons');
        const search = req.query.search || '';

        let query = {};

        if (search) {
            query = {
                $or: [
                    {subject: {$regex: search, $options: 'i'}},
                    {location: { $regex: search, $options: 'i' }},
                    {$expr: {
                        $regexMatch: {
                            input: {$toString: "$availableSpace"},
                            regex: search,
                            options: 'i'
                        }
                    }}
                ]}
        }

        const results = await lessons.find(query).toArray();
        res.send(results);
    } catch (err) {
        next(err);
    }
});

//Receives enrolment number from lesson id
router.get("/enrolment/:id", async (req, res, next) => {
    try{
        const lessons = db.collection('lessons');
        const lesson = await lessons.findOne({id: Number(req.params.id)});

        const enrolment = lesson.totalSpace - lesson.availableSpace;
        
        res.send({lessonid: lesson.id, enrolment: enrolment});
    }
    catch(err) {
        next(err)
    }
})

//Retrieves teacher information from the teachers collection
router.get('/teachers', async (req, res, next) => {
    try{
        const teacherCollection = db.collection('teachers');
        const teachers = await teacherCollection.find().toArray();

        res.send(teachers);

    } catch (err) {
        next(err);
    }
});



//Retrieve all lessons taught by a specific teacher
router.get("/teachers/:teacherId/lessons", async (req, res, next) => {
    try{
        const lessonCollection = db.collection('lessons');
        const lessons = await lessonCollection.find({teacherId: Number(req.params.teacherId)}).toArray();

        res.send(lessons)
    }
    catch(err){
        next(err);
    }
})


//Inserts order information to the collection
router.post('/orders', async (req, res, next) => {
    try {
        const result = await db.collection('order').insertOne(req.body);
        res.status(201).send({msg: 'success', insertedId: result.insertedId});
    } catch (err) {
        next(err);
    }
});

//Update lesson information in the database
router.put('/lessons/:id', async (req, res, next) => {
    try {
        if (!ObjectId.isValid(req.params.id)) {
            return res.status(400).send({ msg: 'Invalid ObjectId' });
        }

        const result = await db.collection('lessons').updateOne(
            { _id: new ObjectId(req.params.id) },
            { $set: req.body }
        );

        res.send(result.matchedCount === 1 ? { msg: 'success' } : { msg: 'error' });
    } catch (err) {
        next(err);
    }
});


module.exports = (database) => {
    db = database;
    return router;
};