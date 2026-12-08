import Tour from "../models/Tour.js";

// GET all tours
export const getAllTours = async (req, res) => {
  try {
    const tours = await Tour.find().sort({ createdAt: -1 });
    res.status(200).json(tours);
  } catch (err) {
    console.error("Get All Tours Error:", err);
    res.status(500).json({ success: false, message: "Failed to fetch tours" });
  }
};

export const getTours = getAllTours;

// GET single tour by ID
export const getTourById = async (req, res) => {
  try {
    const tour = await Tour.findById(req.params.id);
    if (!tour) {
      return res.status(404).json({ success: false, message: "Tour not found" });
    }
    res.status(200).json(tour);
  } catch (err) {
    console.error("Get Tour By ID Error:", err);
    res.status(500).json({ success: false, message: "Failed to fetch tour" });
  }
};

export const getSingleTour = getTourById;

const extractFileUrl = (file) => {
  if (!file) return "";
  if (file.path && (file.path.startsWith("http://") || file.path.startsWith("https://"))) {
    return file.path;
  }
  if (file.secure_url) {
    return file.secure_url;
  }
  if (file.filename) {
    return `/uploads/${file.filename}`;
  }
  return file.path || "";
};

const isValidString = (value) =>
  typeof value === "string" &&
  value.trim() !== "" &&
  value !== "null" &&
  value !== "undefined" &&
  value !== "[object Object]";

const isValidPdfUrlOrPath = (value) => {
  if (!isValidString(value)) return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/uploads/") ||
    trimmed.toLowerCase().endsWith(".pdf")
  );
};

const parseListField = (field) => {
  if (!field) return [];
  if (Array.isArray(field)) return field;
  if (typeof field === "string") {
    try {
      const parsed = JSON.parse(field);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fallback: split by newline if present, otherwise by comma
      const separator = field.includes("\n") ? "\n" : ",";
      return field
        .split(separator)
        .map((item) => item.replace(/^[\s•\-*]+/, "").trim())
        .filter((item) => item.length > 0);
    }
  }
  return [];
};

const extractUploadedFiles = (req) => {
  const imagePaths = [];
  let singleImage = "";
  let itineraryPdfPath = "";

  const handleFile = (file) => {
    if (!file) return;
    const fileUrl = extractFileUrl(file);
    if (!fileUrl) return;

    if (file.fieldname === "itineraryPdf" || file.fieldname === "itinerary") {
      itineraryPdfPath = fileUrl;
    } else if (file.fieldname === "image") {
      singleImage = fileUrl;
      imagePaths.push(fileUrl);
    } else {
      imagePaths.push(fileUrl);
    }
  };

  if (req.files) {
    if (Array.isArray(req.files)) {
      req.files.forEach(handleFile);
    } else if (typeof req.files === "object") {
      if (Array.isArray(req.files.image) && req.files.image.length > 0) {
        singleImage = extractFileUrl(req.files.image[0]);
        if (singleImage) imagePaths.push(singleImage);
      }
      if (Array.isArray(req.files.images)) {
        req.files.images.forEach((file) => {
          const url = extractFileUrl(file);
          if (url) imagePaths.push(url);
        });
      }
      if (Array.isArray(req.files.itineraryPdf) && req.files.itineraryPdf.length > 0) {
        itineraryPdfPath = extractFileUrl(req.files.itineraryPdf[0]);
      } else if (Array.isArray(req.files.itinerary) && req.files.itinerary.length > 0) {
        itineraryPdfPath = extractFileUrl(req.files.itinerary[0]);
      }
    }
  } else if (req.file) {
    handleFile(req.file);
  }

  return { imagePaths, singleImage, itineraryPdfPath };
};

// CREATE new tour
export const createTour = async (req, res) => {
  try {
    const { title, name, destination, duration, price, currency, pricingUnit, rating, reviews, inclusions, exclusions, highlights, isFeatured } = req.body;

    const { imagePaths, singleImage, itineraryPdfPath } = extractUploadedFiles(req);
    const bodyPdfUrl = isValidPdfUrlOrPath(req.body.itineraryPdf)
      ? req.body.itineraryPdf.trim()
      : isValidPdfUrlOrPath(req.body.itinerary)
        ? req.body.itinerary.trim()
        : "";
    const finalPdfUrl = itineraryPdfPath || bodyPdfUrl;

    const newTour = new Tour({
      name: name || title || "Untitled Tour",
      destination: destination || "N/A",
      duration: duration || "",
      price: price !== undefined ? String(price) : "0",
      currency: currency || "INR",
      pricingUnit: pricingUnit || "per person",
      rating: rating ? Number(rating) : 0,
      reviews: reviews ? Number(reviews) : 0,
      inclusions: parseListField(inclusions),
      exclusions: parseListField(exclusions),
      highlights: parseListField(highlights),
      isFeatured: isFeatured === "true" || isFeatured === true,
      image: singleImage || (imagePaths.length > 0 ? imagePaths[0] : (isValidString(req.body.image) ? req.body.image.trim() : "")),
      images: imagePaths,
      itineraryPdf: finalPdfUrl,
      itinerary: finalPdfUrl || (isValidString(req.body.itinerary) ? req.body.itinerary.trim() : ""),
    });

    await newTour.save();
    const tourObj = newTour.toObject();
    res.status(201).json({ success: true, tour: newTour, ...tourObj });
  } catch (error) {
    console.error("Create Tour Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// UPDATE tour
export const updateTour = async (req, res) => {
  try {
    const { title, name, destination, duration, price, currency, pricingUnit, rating, reviews, inclusions, exclusions, highlights, isFeatured } = req.body;

    const tour = await Tour.findById(req.params.id);
    if (!tour) {
      return res.status(404).json({ success: false, message: "Tour not found" });
    }

    let updateData = { ...req.body };

    // Remove file fields from updateData initially to prevent accidental overwrites with empty values
    delete updateData.image;
    delete updateData.images;
    delete updateData.itinerary;
    delete updateData.itineraryPdf;

    if (name || title) updateData.name = name || title;
    if (destination) updateData.destination = destination;
    if (duration !== undefined) updateData.duration = duration;
    if (price !== undefined) updateData.price = String(price);
    if (currency) updateData.currency = currency;
    if (pricingUnit) updateData.pricingUnit = pricingUnit;
    if (rating !== undefined) updateData.rating = Number(rating);
    if (reviews !== undefined) updateData.reviews = Number(reviews);

    if (inclusions !== undefined) {
      updateData.inclusions = parseListField(inclusions);
    }
    if (exclusions !== undefined) {
      updateData.exclusions = parseListField(exclusions);
    }
    if (highlights !== undefined) {
      updateData.highlights = parseListField(highlights);
    }
    if (isFeatured !== undefined) {
      updateData.isFeatured = isFeatured === "true" || isFeatured === true;
    }

    const { imagePaths, singleImage, itineraryPdfPath } = extractUploadedFiles(req);

    if (singleImage) {
      updateData.image = singleImage;
    } else if (isValidString(req.body.image)) {
      updateData.image = req.body.image.trim();
    }

    if (imagePaths.length > 0) {
      updateData.images = imagePaths;
    }

    if (itineraryPdfPath) {
      updateData.itineraryPdf = itineraryPdfPath;
      updateData.itinerary = itineraryPdfPath;
    } else if (isValidPdfUrlOrPath(req.body.itineraryPdf)) {
      const validUrl = req.body.itineraryPdf.trim();
      updateData.itineraryPdf = validUrl;
      updateData.itinerary = validUrl;
    } else if (isValidPdfUrlOrPath(req.body.itinerary)) {
      const validUrl = req.body.itinerary.trim();
      updateData.itineraryPdf = validUrl;
      updateData.itinerary = validUrl;
    } else if (
      isValidString(req.body.itinerary) &&
      !isValidPdfUrlOrPath(tour.itinerary) &&
      !isValidPdfUrlOrPath(tour.itineraryPdf)
    ) {
      updateData.itinerary = req.body.itinerary.trim();
    }

    const updatedTour = await Tour.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true }
    );

    const tourObj = updatedTour.toObject();
    res.status(200).json({ success: true, tour: updatedTour, ...tourObj });
  } catch (error) {
    console.error("Update Tour Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE tour
export const deleteTour = async (req, res) => {
  try {
    const tour = await Tour.findByIdAndDelete(req.params.id);
    if (!tour) {
      return res.status(404).json({ success: false, message: "Tour not found" });
    }
    res.status(200).json({ success: true, message: "Tour deleted successfully" });
  } catch (error) {
    console.error("Delete Tour Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};
