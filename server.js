require("dotenv").config();

const express = require("express");
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const app = express();
const PORT = process.env.PORT || 3000;

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

// FILE UPLOAD SETTINGS

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 20 * 1024 * 1024
    },
    fileFilter: (req, file, callback) => {

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "video/mp4",
            "video/webm",
            "video/quicktime"
        ];

        if (allowedTypes.includes(file.mimetype)) {
            callback(null, true);
        } else {
            callback(new Error("Unsupported file type."));
        }
    }
});

app.use(express.json());

app.use(express.static(path.join(__dirname, "public")));

// GET ALL MEMORIES

app.get("/memories", async (req, res) => {

    try {

        const { data, error } = await supabase
            .from("memories")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            console.error(error);
            return res.status(500).json({
                error: error.message
            });
        }

        res.json(data);

    } catch (error) {

        console.error(error);

        res.status(500).json({
            error: "Could not load memories."
        });

    }

});

// ADD MEMORY

app.post("/memories", upload.single("image"), async (req, res) => {

    try {

        const { title, description } = req.body;

        if (!title || !description) {
            return res.status(400).json({
                error: "Title and description are required."
            });
        }

        let imageUrl = null;
        let mediaType = null;

        if (req.file) {

            const extension = path.extname(req.file.originalname)
                .toLowerCase();

            const fileName = crypto.randomUUID() + extension;

            mediaType = req.file.mimetype.startsWith("video/")
                ? "video"
                : "image";

            const { error: uploadError } = await supabase.storage
                .from("memory-images")
                .upload(fileName, req.file.buffer, {
                    contentType: req.file.mimetype,
                    upsert: false
                });

            if (uploadError) {

                console.error(uploadError);

                return res.status(500).json({
                    error: uploadError.message
                });

            }

            const { data: publicUrlData } = supabase.storage
                .from("memory-images")
                .getPublicUrl(fileName);

            imageUrl = publicUrlData.publicUrl;

        }

        const { data, error } = await supabase
            .from("memories")
            .insert([{
                title: title,
                description: description,
                image_url: imageUrl,
                media_type: mediaType
            }])
            .select();

        if (error) {

            console.error(error);

            return res.status(500).json({
                error: error.message
            });

        }

        res.json(data[0]);

    } catch (error) {

        console.error(error);

        res.status(500).json({
            error: error.message || "Something went wrong."
        });

    }

});

// DELETE MEMORY

app.delete("/memories/:id", async (req, res) => {

    try {

        const id = req.params.id;

        const { error } = await supabase
            .from("memories")
            .delete()
            .eq("id", id);

        if (error) {

            console.error(error);

            return res.status(500).json({
                error: error.message
            });

        }

        res.json({
            message: "Memory deleted"
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            error: "Could not delete memory."
        });

    }

});

// UPLOAD ERROR HANDLING

app.use((err, req, res, next) => {

    console.error(err);

    res.status(400).json({
        error: err.message || "Upload failed."
    });

});

// START SERVER

app.listen(PORT, () => {
    console.log(`Website running on port ${PORT}`);
});
