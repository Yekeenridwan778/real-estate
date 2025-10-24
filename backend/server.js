// backend/server.js
import express from "express";
import bodyParser from "body-parser";
import fs from "fs";
import path from "path";
import cors from "cors";
import SibApiV3Sdk from "sib-api-v3-sdk";
import dotenv from "dotenv";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json({ limit: "50mb" }));
app.use(bodyParser.urlencoded({ extended: true, limit: "50mb" }));

// Serve frontend
app.use(express.static(path.join(__dirname, "../frontend")));

// Property data file
const propertyFile = path.join(__dirname, "data", "properties.json");

// Routes
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

app.get("/properties", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/properties.html"));
});

app.get("/contact", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/contact.html"));
});

// 🏡 Get properties
app.get("/api/properties", (req, res) => {
  fs.readFile(propertyFile, (err, data) => {
    if (err) return res.status(500).json({ message: "Error reading data file" });
    try {
      res.json(JSON.parse(data));
    } catch {
      res.json([]);
    }
  });
});

// 🔐 Admin login
app.post("/api/admin/login", (req, res) => {
  const { username, password } = req.body;
  if (username === "admin" && password === "teefect123") {
    res.json({ success: true, message: "Login successful" });
  } else {
    res.json({ success: false, message: "Invalid credentials" });
  }
});

// 🏡 Add property
app.post("/api/properties/add", (req, res) => {
  let newProperty = req.body;

  if (newProperty.image) {
    newProperty.images = newProperty.image.split(",").map((img) => img.trim());
    delete newProperty.image;
  }

  if (!Array.isArray(newProperty.images)) {
    newProperty.images = [];
  }

  fs.readFile(propertyFile, (err, data) => {
    let properties = [];
    if (!err && data.length > 0) {
      try {
        properties = JSON.parse(data);
      } catch {
        properties = [];
      }
    }

    properties.push(newProperty);

    fs.writeFile(propertyFile, JSON.stringify(properties, null, 2), (err) => {
      if (err) return res.status(500).json({ message: "Error saving property" });
      res.json({ message: "Property added successfully" });
    });
  });
});

// ❌ Delete property
app.post("/api/properties/delete", (req, res) => {
  const { id } = req.body;

  fs.readFile(propertyFile, (err, data) => {
    if (err) return res.status(500).json({ message: "Error reading file" });

    let properties = [];
    try {
      properties = JSON.parse(data);
    } catch {
      return res.status(500).json({ message: "Corrupted properties file" });
    }

    const updated = properties.filter((p) => p.id !== id);

    fs.writeFile(propertyFile, JSON.stringify(updated, null, 2), (err) => {
      if (err) return res.status(500).json({ message: "Error deleting property" });
      res.json({ message: "Property deleted successfully" });
    });
  });
});

// 📧 Contact Form (Brevo API + Auto Reply)
app.post("/api/contact", async (req, res) => {
  const { name, email, property, message } = req.body;

  const defaultClient = SibApiV3Sdk.ApiClient.instance;
  const apiKey = defaultClient.authentications["api-key"];
  apiKey.apiKey = process.env.BREVO_API_KEY;

  const apiInstance = new SibApiV3Sdk.TransactionalEmailsApi();

  try {
    // 📨 Message to Admin
    await apiInstance.sendTransacEmail({
      sender: { name: "Teefect Real Estate", email: process.env.BREVO_SENDER_EMAIL },
      to: [{ email: "yekeenridwan777+admin@gmail.com", name: "Teefect Admin" }],
      subject: `📩 New Enquiry from ${name}`,
      htmlContent: `
        <h3>New Enquiry Received</h3>
        <p><strong>Name:</strong> ${name}</p>
        <p><strong>Email:</strong> ${email}</p>
        ${property ? `<p><strong>Property:</strong> ${property}</p>` : ""}
        <p><strong>Message:</strong><br>${message}</p>
        <hr>
        <p>Sent from Teefect Real Estate website</p>
      `,
    });

    // 🤖 Auto reply to user
    await apiInstance.sendTransacEmail({
      sender: { name: "Teefect Real Estate", email: process.env.BREVO_SENDER_EMAIL },
      to: [{ email, name }],
      subject: "Thank you for contacting Teefect Real Estate",
      htmlContent: `
        <div style="font-family:Arial,sans-serif;padding:20px;">
          <h3>Hi ${name},</h3>
          <p>Thank you for reaching out to Teefect Real Estate!</p>
          ${property ? `<p>We’ve received your message about "<strong>${property}</strong>" and will get back to you soon.</p>` : ""}
          <p>Your message:</p>
          <blockquote>${message}</blockquote>
          <p style="margin-top:15px;">Best regards,<br><strong>Teefect Real Estate Team</strong></p>
        </div>
      `,
    });

    console.log(`📧 Message sent successfully to admin and auto-reply to ${email}`);
    res.json({ success: true, message: "✅ Message sent successfully!" });

  } catch (error) {
    console.error("❌ Error sending email:", error);
    if (error.response) console.error("BREVO ERROR DETAILS:", error.response.text);
    res.status(500).json({ success: false, message: "❌ Failed to send message. Please try again later." });
  }
});

// ✅ Start server
app.listen(PORT, () => {
  console.log(`✅ Server running at http://localhost:${PORT}`);
});
