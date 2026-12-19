import express from 'express';
import cors from 'cors';

app.use(cors());
app.use(express.json());

const app = express();
const port = 3000;

app.get('/', (req, res) => {
    res.send('Hello World!');
});

app.listen(port, () => {
    console.log(`Example app listening on port ${port}`);
});