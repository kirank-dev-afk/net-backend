const express = require("express");
const path = require("path");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcrypt");
require("dotenv").config();

const app = express();
app.use(express.json());
app.use(cors());
app.use("/videos", express.static(path.join(__dirname, "videos")));

mongoose.connect(process.env.MONGODB_URI).then(()=>console.log("MONGO DB connected")).catch((err)=>console.log(err));

const mediaFields = {
    name:String,
    type:{ type: String, enum: ["movie", "series"], default: "movie" },
    video:String,
    trailer:String,
    desc:String,
    cast:mongoose.Schema.Types.Mixed,
    genre:mongoose.Schema.Types.Mixed,
    cover:String,
    poster:String,
    rating:mongoose.Schema.Types.Mixed,
    streams:String,
    likes:{ type: Number, default: 0 },
    episodes:[{
      season:{ type: Number, default: 1 },
      episodeNumber:Number,
      title:String,
      video:String,
    }],
  };

const MoviesSchema = new mongoose.Schema(mediaFields);
const SeriesSchema = new mongoose.Schema({
  ...mediaFields,
  type: { type: String, enum: ["movie", "series"], default: "series" },
});

  const UserSchema = new mongoose.Schema({
    username:String,
    email:String,
    password:String,
  })

  const MovieModel = mongoose.model("movies",MoviesSchema);
  const SeriesModel = mongoose.model("series",SeriesSchema);
  const UserModel = mongoose.model("users",UserSchema);

  app.post("/login",async(req,res)=>{
    try {
      const {email,password} = req.body;
      if (!email || !password) {
        return res.status(400).json({message:"Email and password are required"});
      }
      const user = await UserModel.findOne({email: email.trim()});
      if(!user){
        return res.status(404).json({message:"user not found"});
      }
      const match=await bcrypt.compare(password,user.password);
      if(!match){
        return res.status(401).json({message:"Incorrect password"});
      }
      res.json({message:"Login successful"});
    } catch (error) {
      res.status(500).json({message: error.message});
    }
  });

  app.post("/signup",async(req,res)=>{
    try{
      const {email,password,username}=req.body;
      const hashpass = await bcrypt.hash(password,10);
      const user = new UserModel({
        username:username,
        email: email.trim(),
        password:hashpass
      });
      await user.save();
      res.json({message:"user added"})
    }
      catch(error){
      res.status(500).json({message: error.message});
    }
  } ) 

  function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function buildMediaFilter({ q, genre, type }) {
    const conditions = [];

    if (q && q.trim()) {
      const regex = new RegExp(escapeRegex(q.trim()), "i");
      conditions.push({ $or: [{ name: regex }, { genre: regex }, { cast: regex }] });
    }

    if (genre && genre.trim()) {
      conditions.push({ genre: new RegExp(escapeRegex(genre.trim()), "i") });
    }

    if (type === "series") {
      conditions.push({ type: "series" });
    } else if (type === "movie") {
      conditions.push({ $or: [{ type: "movie" }, { type: { $exists: false } }] });
    }

    return conditions.length > 0 ? { $and: conditions } : {};
  }

  async function findAcrossModels(Model, fallbackModel, query) {
    return (await query(Model)) || (fallbackModel ? await query(fallbackModel) : null);
  }

  function registerMediaRoutes(basePath, Model, fallbackModel, defaultType) {
    app.get(basePath, async (req, res) => {
      try {
        res.json(await Model.find(buildMediaFilter(req.query)));
      } catch (error) {
        res.status(500).json({ message: error.message });
      }
    });

    app.get(`${basePath}/:id`, async (req, res) => {
      try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
          return res.status(400).json({ message: "Invalid ID" });
        }
        const item = await findAcrossModels(Model, fallbackModel, (M) => M.findById(id));
        if (!item) return res.status(404).json({ message: "Item not found" });
        res.json(item);
      } catch (error) {
        res.status(500).json({ message: error.message });
      }
    });

    app.post(basePath, async (req, res) => {
      try {
        const { name, video, poster } = req.body;
        if (!name || !video || !poster) {
          return res.status(400).json({ message: "name, video, and poster are required" });
        }
        const item = await Model.create({ type: defaultType, ...req.body });
        res.status(201).json(item);
      } catch (error) {
        res.status(500).json({ message: error.message });
      }
    });

    app.patch(`${basePath}/:id/like`, async (req, res) => {
      try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
          return res.status(400).json({ message: "Invalid ID" });
        }
        const item = await findAcrossModels(Model, fallbackModel, (M) =>
          M.findByIdAndUpdate(id, { $inc: { likes: 1 } }, { new: true })
        );
        if (!item) return res.status(404).json({ message: "Item not found" });
        res.json(item);
      } catch (error) {
        res.status(500).json({ message: error.message });
      }
    });
  }

  registerMediaRoutes('/movies', MovieModel, SeriesModel, 'movie');
  registerMediaRoutes('/series', SeriesModel, MovieModel, 'series');

app.get("/test",(req,res) => {
    console.log("Test Ok");
    res.send("Test Ok");
})

app.listen(5000,()=>{
    console.log("port running at 5000")
})