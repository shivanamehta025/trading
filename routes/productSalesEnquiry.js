
const express = require("express");
const sql = require("mssql");
const { getPool } = require("../db");

const router = express.Router();

router.post("/product-enquiry/send-whatsapp", async (req, res) => {
  let pool;
  let enquiryId;

  try {
    const {
      databaseName,
      customerId,
      customerName,
      customerPhone,
      productId,
      productName,
      salespersonUserId,
      salespersonName,
      salespersonPhone,
      lastPurchasedQty,
      lastPurchaseDate,
    } = req.body;

    // 1. Validate required information
    if (
      !databaseName ||
      !customerId ||
      !customerPhone ||
      !productId ||
      !productName ||
      !salespersonUserId
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Database, customer, product and salesperson details are required.",
      });
    }

    // Use your existing database allowlist/configuration here.
    const allowedDatabases = (
      process.env.ALLOWED_DATABASES || ""
    )
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);

    if (!allowedDatabases.includes(databaseName)) {
      return res.status(400).json({
        success: false,
        message: "Invalid database name.",
      });
    }

    // 2. Get SQL Server connection
    pool = await getPool(databaseName);

    // 3. Insert enquiry BEFORE sending WhatsApp
    const insertResult = await pool
      .request()
      .input("CustomerId", sql.NVarChar(100), String(customerId))
      .input("CustomerName", sql.NVarChar(200), customerName || null)
      .input("CustomerPhone", sql.NVarChar(20), String(customerPhone))
      .input("ProductId", sql.NVarChar(100), String(productId))
      .input("ProductName", sql.NVarChar(200), String(productName))
      .input(
        "SalespersonUserId",
        sql.NVarChar(100),
        String(salespersonUserId)
      )
      .input(
        "SalespersonName",
        sql.NVarChar(150),
        salespersonName || null
      )
      .input(
        "SalespersonPhone",
        sql.NVarChar(20),
        salespersonPhone || null
      )
      .query(`
        INSERT INTO dbo.SM_WHATSAPP_PRODUCT_ENQUIRY
        (
          CUSTOMERID,
          CUSTOMERNAME,
          CUSTOMERPHONE,
          PRODUCTID,
          PRODUCTNAME,
          SALESPERSONUSERID,
          SALESPERSONNAME,
          SALESPERSONPHONE,
          MESSAGESTATUS,
          RESPONSESTATUS
        )
        OUTPUT INSERTED.ENQUIRYID
        VALUES
        (
          @CustomerId,
          @CustomerName,
          @CustomerPhone,
          @ProductId,
          @ProductName,
          @SalespersonUserId,
          @SalespersonName,
          @SalespersonPhone,
          'PENDING',
          'PENDING'
        );
      `);

    enquiryId = insertResult.recordset[0].ENQUIRYID;

    console.log("PRODUCT ENQUIRY SAVED:", enquiryId);

    // 4. Prepare the form URL using the newly generated enquiry ID
    const formBaseUrl = process.env.PRODUCT_ENQUIRY_FORM_URL;

    if (!formBaseUrl) {
      throw new Error(
        "PRODUCT_ENQUIRY_FORM_URL is missing from .env"
      );
    }

    const formUrl = new URL(formBaseUrl);
    formUrl.searchParams.set("enquiryId", enquiryId);
    formUrl.searchParams.set("response", "interested");

    // 5. Send the approved WhatsApp template
    const YOURUID = process.env.M2M_UID;
    const API_ACCESS_TOKEN = process.env.M2M_TOKEN;
    const PHONE_NUMBER_ID = process.env.M2M_PHONE_NUMBER_ID;

    if (!YOURUID || !API_ACCESS_TOKEN || !PHONE_NUMBER_ID) {
      throw new Error("WhatsApp gateway configuration is missing.");
    }

    let phoneNumber = String(customerPhone).replace(/\D/g, "");
    phoneNumber = phoneNumber.replace(/^0+/, "");

    if (phoneNumber.length === 10) {
      phoneNumber = "91" + phoneNumber;
    }

    if (phoneNumber.length < 11 || phoneNumber.length > 15) {
      throw new Error("Invalid customer WhatsApp number.");
    }

    const clean = (value) =>
      String(value ?? "")
        .replace(/[\n\r\t]+/g, " ")
        .replace(/\s{2,}/g, " ")
        .trim();

    const templateParameters = [
      clean(customerName || "Customer"),
      clean(productName),
      clean(lastPurchasedQty ?? "N/A"),
      clean(lastPurchaseDate ?? "N/A"),
    ];

    const whatsappUrl =
      `https://login.mart2meta.com/api/${YOURUID}/contact/send-template`;

    const requestBody = {
      from_phone_number_id: PHONE_NUMBER_ID,
      phone_number: phoneNumber,
      template_name: "product_sales_enquiry",
      template_language: "en_us",
      template_media_type: "simple",
      parameters: templateParameters
        .map((value) => `{${value.replace(/[,{}]/g, " ")}}`)
        .join(","),

      // Confirm these URL-button fields against your
      // Mart2Meta template/API configuration before enabling.
      dynamic_url_1: formUrl.toString(),
    };

    const gatewayResponse = await fetch(whatsappUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_ACCESS_TOKEN}`,
      },
      body: JSON.stringify(requestBody),
    });

    const gatewayText = await gatewayResponse.text();

    let gatewayData;
    try {
      gatewayData = JSON.parse(gatewayText);
    } catch {
      gatewayData = null;
    }

    const gatewayFailed =
      !gatewayResponse.ok ||
      gatewayData?.error ||
      gatewayData?.success === false ||
      gatewayData?.status === "error";

    if (gatewayFailed) {
      await pool
        .request()
        .input("EnquiryId", sql.UniqueIdentifier, enquiryId)
        .query(`
          UPDATE dbo.SM_WHATSAPP_PRODUCT_ENQUIRY
          SET MESSAGESTATUS = 'FAILED',
              UPDATEDAT = SYSDATETIME()
          WHERE ENQUIRYID = @EnquiryId;
        `);

      return res.status(502).json({
        success: false,
        enquiryId,
        message:
          "Enquiry saved, but WhatsApp message sending failed.",
        gatewayResponse: gatewayData || gatewayText,
      });
    }

    // 6. Update SQL status after successful gateway response
    await pool
      .request()
      .input("EnquiryId", sql.UniqueIdentifier, enquiryId)
      .query(`
        UPDATE dbo.SM_WHATSAPP_PRODUCT_ENQUIRY
        SET MESSAGESTATUS = 'SENT',
            UPDATEDAT = SYSDATETIME()
        WHERE ENQUIRYID = @EnquiryId;
      `);

    return res.json({
      success: true,
      enquiryId,
      message: "Enquiry saved and WhatsApp message sent.",
      formUrl: formUrl.toString(),
      gatewayResponse: gatewayData || gatewayText,
    });
  } catch (error) {
    console.error("PRODUCT SALES WHATSAPP ERROR:", error);

    // Keep the inserted enquiry for troubleshooting if sending fails.
    if (pool && enquiryId) {
      try {
        await pool
          .request()
          .input("EnquiryId", sql.UniqueIdentifier, enquiryId)
          .query(`
            UPDATE dbo.SM_WHATSAPP_PRODUCT_ENQUIRY
            SET MESSAGESTATUS = 'FAILED',
                UPDATEDAT = SYSDATETIME()
            WHERE ENQUIRYID = @EnquiryId;
          `);
      } catch (updateError) {
        console.error("Unable to update enquiry status:", updateError);
      }
    }

    return res.status(500).json({
      success: false,
      enquiryId: enquiryId || null,
      message: error.message || "Unable to process product enquiry.",
    });
  }
});

module.exports = router;
