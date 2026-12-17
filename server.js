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

// Allowed file extensions
const allowedExtensions = [
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".gif",
    ".mp4",
    ".webm",
    ".mov"
];

// File content types
const contentTypes = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime"
};

// Upload configuration
const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 20 * 1024 * 1024
    },

    fileFilter: (req, file, callback) => {
        const extension = path
            .extname(file.originalname)
            .toLowerCase();

        if (allowedExtensions.includes(extension)) {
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

// ADD A MEMORY
app.post(
    "/memories",
    upload.single("image"),
    async (req, res) => {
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
                const extension = path
                    .extname(req.file.originalname)
                    .toLowerCase();

                mediaType = extension.startsWith(".")
                    ? (extension === ".mp4" ||
                       extension === ".webm" ||
                       extension === ".mov")
                        ? "video"
                        : "image"
                    : null;

                const fileName =
                    crypto.randomUUID() + extension;

                const contentType = contentTypes[extension];

                const { error: uploadError } = await supabase
                    .storage
                    .from("memory-images")
                    .upload(
                        fileName,
                        req.file.buffer,
                        {
                            contentType: contentType,
                            upsert: false
                        }
                    );

                if (uploadError) {
                    console.error(uploadError);

                    return res.status(500).json({
                        error: uploadError.message
                    });
                }

                const { data: publicUrlData } = supabase
                    .storage
                    .from("memory-images")
                    .getPublicUrl(fileName);

                imageUrl = publicUrlData.publicUrl;
            }

            const { data, error } = await supabase
                .from("memories")
                .insert([
                    {
                        title,
                        description,
                        image_url: imageUrl,
                        media_type: mediaType
                    }
                ])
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
    }
);

// DELETE A MEMORY
app.delete("/memories/:id", async (req, res) => {
    try {
        const { error } = await supabase
            .from("memories")
            .delete()
            .eq("id", req.params.id);

        if (error) {
            return res.status(500).json({
                error: error.message
            });
        }

        res.json({
            message: "Memory deleted"
        });

    } catch (error) {
        res.status(500).json({
            error: "Could not delete memory."
        });
    }
});

// UPLOAD ERROR HANDLING
app.use((error, req, res, next) => {
    console.error(error);

    res.status(400).json({
        error: error.message || "Upload failed."
    });
});

// START SERVER
app.listen(PORT, () => {
    console.log(`Website running on port ${PORT}`);
});
