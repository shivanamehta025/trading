
const express = require("express");
const router = express.Router();
const sql = require("mssql");
const { getPool } = require("../config/db");

router.post("/send-whatsapp", async (req, res) => {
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

    // 1. Validate required fields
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
          "Database, customer, product, phone and salesperson details are required.",
      });
    }

    console.log("PRODUCT WHATSAPP REQUEST:", {
      databaseName,
      customerId,
      productId,
      salespersonUserId,
    });

    // 2. Connect using your existing database connection function.
    // The previous ALLOWED_DATABASES check has been removed.
    pool = await getPool(databaseName);

    // 3. Normalize and validate the mobile number
    let phoneNumber = String(customerPhone)
      .replace(/\D/g, "")
      .replace(/^0+/, "");

    if (phoneNumber.length === 10) {
      phoneNumber = "91" + phoneNumber;
    }

    if (
      phoneNumber.length < 11 ||
      phoneNumber.length > 15
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer mobile number.",
        mobile: phoneNumber,
      });
    }

    const cleanValue = (value) =>
      String(value ?? "")
        .replace(/[\n\r\t]+/g, " ")
        .replace(/\s{2,}/g, " ")
        .trim();

    // 4. Save enquiry in SQL Server
    const insertResult = await pool
      .request()
      .input("CustomerId", sql.NVarChar(100), String(customerId))
      .input("CustomerName", sql.NVarChar(200), customerName || null)
      .input("CustomerPhone", sql.NVarChar(20), phoneNumber)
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

/*     // 5. Prepare the form URL
  const formBaseUrl = process.env.PRODUCT_ENQUIRY_FORM_URL;

if (!formBaseUrl) {
  throw new Error("PRODUCT_ENQUIRY_FORM_URL is missing from .env");
}

const formUrl = new URL(formBaseUrl);

// Use the parameter name expected by your form.
formUrl.searchParams.set("unqid", String(enquiryId));

console.log("PRODUCT ENQUIRY FORM URL:", formUrl.toString()); */

    // 6. Read Mart2Meta configuration
    const YOURUID = process.env.M2M_UID;
    const API_ACCESS_TOKEN = process.env.M2M_TOKEN;
    const PHONE_NUMBER_ID = process.env.M2M_PHONE_NUMBER_ID;

    if (!YOURUID || !API_ACCESS_TOKEN || !PHONE_NUMBER_ID) {
      throw new Error(
        "WhatsApp gateway configuration is missing in .env"
      );
    }

    // 7. Prepare the approved template parameters
    const templateParameters = [
      cleanValue(customerName || "Customer"),
      cleanValue(productName),
      cleanValue(lastPurchasedQty ?? "N/A"),
      cleanValue(lastPurchaseDate ?? "N/A"),
    ];

    if (templateParameters.some((p) => !p)) {
      return res.status(400).json({
        success: false,
        enquiryId,
        message: "A required WhatsApp template parameter is empty.",
        parameters: templateParameters,
      });
    }

    const whatsappUrl =
      `https://login.mart2meta.com/api/${YOURUID}/contact/send-template`;

    const requestBody = {
      from_phone_number_id: PHONE_NUMBER_ID,
      phone_number: phoneNumber,
      template_name: "product_sales_enquiry",
      template_language: "en_US",
      template_media_type: "simple",
      parameters: templateParameters
        .map((p) => `{${p.replace(/[,{}]/g, " ")}}`)
        .join(","),

      // This is the full URL, as configured in this implementation.
      // Confirm whether Mart2Meta expects a full URL or only a suffix.
     // dynamic_url_1: formUrl.toString(),
    };

    console.log("PRODUCT WHATSAPP MOBILE:", phoneNumber);
    console.log(
      "PRODUCT WHATSAPP REQUEST:",
      JSON.stringify(requestBody, null, 2)
    );

    // 8. Send the WhatsApp template
    const gatewayResponse = await fetch(whatsappUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_ACCESS_TOKEN}`,
      },
      body: JSON.stringify(requestBody),
    });

    const gatewayText = await gatewayResponse.text();

    console.log(
      "PRODUCT WHATSAPP STATUS:",
      gatewayResponse.status
    );
    console.log(
      "PRODUCT WHATSAPP RESPONSE:",
      gatewayText
    );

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
      gatewayData?.status === "error" ||
      gatewayData?.result === "failed";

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
          gatewayData?.error?.message ||
          gatewayData?.message ||
          "Product WhatsApp gateway failed.",
        gatewayStatus: gatewayResponse.status,
        gatewayResponse: gatewayData || gatewayText,
      });
    }

    // 9. Update status after a successful gateway response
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
      mobile: phoneNumber,
      message: "Product enquiry WhatsApp request sent successfully.",
      gatewayResponse: gatewayData || gatewayText,
    });
  } catch (err) {
    console.error("PRODUCT SALES WHATSAPP ERROR:", err);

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
        console.error(
          "Unable to update product enquiry status:",
          updateError
        );
      }
    }

    return res.status(500).json({
      success: false,
      enquiryId: enquiryId || null,
      message: err.message || "Unable to send product WhatsApp enquiry.",
    });
  }
});

module.exports = router;
