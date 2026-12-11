
const express = require("express");
const router = express.Router();
const sql = require("mssql");
const { getPool } = require("../config/db");

router.post("/send-whatsapp", async (req, res) => {

  function formatDate(dateValue) {
  if (!dateValue) return "N/A";

  const dateString = String(dateValue).split("T")[0];
  const parts = dateString.split("-");

  if (parts.length !== 3) return dateValue;

  const [year, month, day] = parts;

  return `${day}/${month}/${year}`;
}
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
      lastPurchaseDate,
    } = req.body;

    // 1. Validate required request fields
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
          "Database, customer, product, customer phone and salesperson ID are required.",
      });
    }

    console.log("PRODUCT WHATSAPP REQUEST:", {
      databaseName,
      customerId,
      productId,
      salespersonUserId,
    });

    // 2. Connect to the selected database
    pool = await getPool(databaseName);

    // 3. Fetch salesperson name and mobile using your SQL query
    const salespersonResult = await pool
      .request()
      .input(
        "SalespersonUserId",
        sql.NVarChar(100),
        String(salespersonUserId).trim()
      )
      .query(`
        SELECT TOP (1)
          SM502_9 AS SALESPERSONPHONE,
          SM502_4 AS SALESPERSONNAME
        FROM dbo.SM502
        INNER JOIN dbo.SM63
          ON SM63_13 = SM502.UNQID
        WHERE SM63_5 = @SalespersonUserId;
      `);

    const salespersonDetails =
      salespersonResult.recordset?.[0];

    const salespersonPhone = String(
      salespersonDetails?.SALESPERSONPHONE ?? ""
    ).trim();

    const salespersonName = String(
      salespersonDetails?.SALESPERSONNAME ?? ""
    ).trim();

    if (!salespersonPhone || !salespersonName) {
      return res.status(400).json({
        success: false,
        message:
          "Salesperson name or mobile number was not found in SM502/SM63.",
        salespersonUserId,
      });
    }

    console.log("Salesperson details fetched successfully.");

    // 4. Normalize customer mobile number
    let phoneNumber = String(customerPhone)
      .replace(/\D/g, "")
      .replace(/^0+/, "");

    if (phoneNumber.length === 10) {
      phoneNumber = '91' + phoneNumber;
    }

    if (
      phoneNumber.length < 11 ||
      phoneNumber.length > 15
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer mobile number.",
      });
    }

    // 5. Clean template values
    const cleanValue = (value) =>
      String(value ?? "")
        .replace(/[\n\r\t]+/g, " ")
        .replace(/\s{2,}/g, " ")
        .trim();

    const cleanedCustomerName =
      cleanValue(customerName) || "Customer";

    const cleanedProductName = cleanValue(productName);
    const cleanedLastPurchaseDate =
      cleanValue(lastPurchaseDate) || "N/A";

    // 6. Insert enquiry and retrieve generated ENQUIRYID
    const insertResult = await pool
      .request()
      .input(
        "CustomerId",
        sql.NVarChar(100),
        String(customerId)
      )
      .input(
        "CustomerName",
        sql.NVarChar(200),
        cleanedCustomerName
      )
      .input(
        "CustomerPhone",
        sql.NVarChar(20),
        phoneNumber
      )
      .input(
        "ProductId",
        sql.NVarChar(100),
        String(productId)
      )
      .input(
        "ProductName",
        sql.NVarChar(200),
        cleanedProductName
      )
      .input(
        "SalespersonUserId",
        sql.NVarChar(100),
        String(salespersonUserId).trim()
      )
      .input(
        "SalespersonName",
        sql.NVarChar(150),
        salespersonName
      )
      .input(
        "SalespersonPhone",
        sql.NVarChar(20),
        salespersonPhone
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

    enquiryId = insertResult.recordset?.[0]?.ENQUIRYID;

    if (!enquiryId) {
      throw new Error(
        "SQL Server did not return the generated enquiry ID."
      );
    }

    const enquiryIdString = String(enquiryId);

    console.log("PRODUCT ENQUIRY SAVED:", enquiryIdString);

    // 7. Read Mart2Meta configuration
    const YOURUID = process.env.M2M_UID;
    const API_ACCESS_TOKEN = process.env.M2M_TOKEN;
    const PHONE_NUMBER_ID =
      process.env.M2M_PHONE_NUMBER_ID;

    if (
      !YOURUID ||
      !API_ACCESS_TOKEN ||
      !PHONE_NUMBER_ID
    ) {
      throw new Error(
        "WhatsApp gateway configuration is missing in .env."
      );
    }

    // 8. Prepare the five approved template parameters
    //
    // {{1}} Customer name
    // {{2}} Product name
    // {{3}} Last purchase date
    // {{4}} Salesperson name
    // {{5}} Salesperson mobile number
    const whatsappCustomerName = cleanValue(customerName)
  .split(",")[0]
  .trim();

    const templateParameters = [
      whatsappCustomerName,
      cleanedProductName,
      formatDate(lastPurchaseDate), 
      cleanValue(salespersonPhone),
      cleanValue(salespersonName),
   
    ];

    if (templateParameters.some((value) => !value)) {
      throw new Error(
        "A required WhatsApp template parameter is empty."
      );
    }

    console.log("Customer name:", whatsappCustomerName);
console.log("Product name:", cleanedProductName);
console.log("Last purchase date:", formatDate(lastPurchaseDate));
console.log("Salesperson name:", cleanValue(salespersonName));
console.log("Salesperson phone:", cleanValue(salespersonPhone));

    const whatsappUrl =
      `https://login.mart2meta.com/api/${YOURUID}/contact/send-template`;

    // 9. Prepare WhatsApp request
    const requestBody = {
      from_phone_number_id: PHONE_NUMBER_ID,
      phone_number: phoneNumber,
      template_name: " guljag_requirement_update",
      template_language: "en_US",
      template_media_type: "simple",

      parameters: templateParameters
        .map((value) =>
          `{${value.replace(/[,{}]/g, " ")}}`
        )
        .join(","),

      // Interested button:
      // https://customer.guljaginfotech.in/fq/product-enquiry/interested?unqid=
      dynamic_url_1: enquiryIdString,

      // Not Interested button:
      // https://customer.guljaginfotech.in/fq/product-enquiry/not-interested?unqid=
      //
      // Confirm that Mart2Meta supports dynamic_url_2.
      dynamic_url_2: enquiryIdString,
    };
    console.log("Template:", requestBody.template_name);
console.log("Template parameters:", requestBody.parameters);

    console.log(
      "PRODUCT WHATSAPP MOBILE:",
      `${phoneNumber.slice(0, 4)}******`
    );

    console.log(
      "PRODUCT WHATSAPP REQUEST:",
      JSON.stringify(
        {
          ...requestBody,
          phone_number: `${phoneNumber.slice(0, 4)}******`,
        },
        null,
        2
      )
    );

    // 10. Send WhatsApp template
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
  Boolean(gatewayData?.error) ||
  gatewayData?.success === false ||
  ["error", "failed"].includes(
    String(gatewayData?.status ?? "").toLowerCase()
  ) ||
  ["error", "failed"].includes(
    String(gatewayData?.result ?? "").toLowerCase()
  ) ||
  (
    gatewayData?.code !== undefined &&
    Number(gatewayData.code) !== 0 &&
    Number(gatewayData.code) !== 200
  );


    // 11. Update failed message status
    if (gatewayFailed) {
      await pool
        .request()
        .input(
          "EnquiryId",
          sql.UniqueIdentifier,
          enquiryIdString
        )
        .query(`
          UPDATE dbo.SM_WHATSAPP_PRODUCT_ENQUIRY
          SET MESSAGESTATUS = 'FAILED',
              UPDATEDAT = SYSDATETIME()
          WHERE ENQUIRYID = @EnquiryId;
        `);

      return res.status(502).json({
        success: false,
        enquiryId: enquiryIdString,
        message:
          gatewayData?.error?.message ||
          gatewayData?.message ||
          "Product WhatsApp gateway failed.",
        gatewayStatus: gatewayResponse.status,
        gatewayResponse: gatewayData || gatewayText,
      });
    }

    // 12. Update successful gateway submission
    await pool
      .request()
      .input(
        "EnquiryId",
        sql.UniqueIdentifier,
        enquiryIdString
      )
      .query(`
        UPDATE dbo.SM_WHATSAPP_PRODUCT_ENQUIRY
        SET MESSAGESTATUS = 'SENT',
            UPDATEDAT = SYSDATETIME()
        WHERE ENQUIRYID = @EnquiryId;
      `);

    return res.json({
      success: true,
      enquiryId: enquiryIdString,
      message:
        "Product enquiry WhatsApp request sent successfully.",
      gatewayResponse: gatewayData || gatewayText,
    });
  } catch (err) {
    console.error("PRODUCT SALES WHATSAPP ERROR:", err);

    // Mark an existing enquiry as failed if processing fails
    if (pool && enquiryId) {
      try {
        await pool
          .request()
          .input(
            "EnquiryId",
            sql.UniqueIdentifier,
            String(enquiryId)
          )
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
      enquiryId: enquiryId ? String(enquiryId) : null,
      message:
        err.message ||
        "Unable to send product WhatsApp enquiry.",
    });
  }
});

module.exports = router;
