const express = require("express");
const router = express.Router();

const sql = require("mssql");
const { getPool } = require("../config/db");
router.post("/sales-dashboard", async (req, res) => {

  try {

    const {
      databaseName,
      userId
    } = req.body;

    console.log("DATABASE RECEIVED =", databaseName);

    const pool =
      await getPool(databaseName);

    const result =
      await pool.request()

      .input(
        "WHAT",
        sql.VarChar,
        "SALES"
      )

      .input(
        "USERID",
        sql.VarChar,
        userId
      )

      .execute(
        "A_SP_FOR_DASHBOARD_APP"
      );

    res.json({

  success: true,

  MTDSALES:
      result.recordsets[0][0]
          ?.MTDSALES ?? 0,
           
  TODAYSALES:
      result.recordsets[1][0]
          ?.TODAYSALES ?? 0,

  TOTALCHALLANS:
      result.recordsets[2][0]
          ?.TOTALCHALLANS ?? 0,

  CUSTOMERS:
      result.recordsets[3][0]
          ?.CUSTOMERS ?? 0,

 
  // ========================================
// MONTH
// ========================================

CURRENTMTD:
    result.recordsets[5]?.[0]?.CurrentMTD ?? 0,

LASTMTD:
    result.recordsets[5]?.[0]?.LastMTD ?? 0,

MTDGROWTHPERCENT:
    result.recordsets[5]?.[0]?.MTDGrowthPercent ?? 0,


// ========================================
// QUARTER
// ========================================

CURRENTQTD:
    result.recordsets[5]?.[0]?.CurrentQTD ?? 0,

LASTQTD:
    result.recordsets[5]?.[0]?.LastQTD ?? 0,

QTDGROWTHPERCENT:
    result.recordsets[5]?.[0]?.QTDGrowthPercent ?? 0,

QUARTERNO:
    result.recordsets[5]?.[0]?.QuarterNo ?? 0,

CURRENTQUARTERSTART:
    result.recordsets[5]?.[0]?.CurrentQuarterStart ?? null,

CURRENTQUARTEREND:
    result.recordsets[5]?.[0]?.CurrentQuarterEnd ?? null,

PREVIOUSQUARTERSTART:
    result.recordsets[5]?.[0]?.PreviousQuarterStart ?? null,

PREVIOUSQUARTEREND:
    result.recordsets[5]?.[0]?.PreviousQuarterEnd ?? null,


// ========================================
// FINANCIAL YEAR
// ========================================

CURRENTYTD:
    result.recordsets[5]?.[0]?.CurrentYTD ?? 0,

LASTYTD:
    result.recordsets[5]?.[0]?.LastYTD ?? 0,

YTDGROWTHPERCENT:
    result.recordsets[5]?.[0]?.YTDGrowthPercent ?? 0,

  MONTHLYTREND:
      result.recordsets[4] ?? [],

      DUEAMOUNT:
      result.recordsets[6]?.[0]?.DUEAMOUNT ?? 0,

      TOPDUECUSTOMERS: result.recordsets[7] ?? [],

      TODAYSALESLIST: result.recordsets[8] ?? [],
      
      //weeklyTrend : result.recordsets[9]?? [],

      TOPDUECUSTOMERSBYDUEDAYS: result.recordsets[9] ?? [],

      CurrentQty: result.recordsets[11][0]?.CurrentQty ?? 0,
      avgLast3MonthsQty:result.recordsets[11][0]?.avgLast3MonthsQty ?? 0,
      TargetQty: result.recordsets[11][0]?.TargetQty ?? 0,
      RemainingQty: result.recordsets[11][0]?.RemainingQty ?? 0,
      ExcessQty: result.recordsets[11][0]?.ExcessQty ?? 0,
      AchievementPercent: result.recordsets[11][0]?.AchievementPercent ?? 0,
      //MonthlyTarget: result.recordsets[11][0]?.MonthlyTarget ?? 0,
     // MTDTarget: result.recordsets[11][0]?.MTDTarget ?? 0,

});

  } catch (err) {

    console.log(err);

    res.status(500).json({

      success: false,

      message: err.message,
    });
  }
});
router.post("/top-growing-products", async (req, res) => {

  const { databaseName, userId } = req.body;

  try {

    const pool = await getPool(databaseName);

    const result = await pool.request()

      .input("WHAT", sql.VarChar, "TOP_GROWING_PRODUCTS")

      .input("USERID", sql.VarChar, userId)

      .execute("A_SP_FOR_DASHBOARD_APP");

    res.json(result.recordset);

  } catch (err) {

    console.error(err);

    res.status(500).json(err.message);

  }

});

router.post('/customer-health-details', async (req, res) => {

  try {
    console.log("Customer Health Route Hit");

    const { databaseName, userId, type } = req.body;

    const pool = await getPool(databaseName);

    const result = await pool.request()

      .input('WHAT', sql.NVarChar(100), 'CUSTOMER_HEALTH_DETAILS')
      .input('USERID', sql.NVarChar(100), userId)
      .input('TYPE', sql.NVarChar(50), type)

      .execute('A_SP_FOR_DASHBOARD_APP');

    res.json(result.recordset);

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message,
    });

  }

});

router.post("/top-growing-customers", async (req, res) => {

  const { databaseName, userId } = req.body;

  try {

    const pool = await getPool(databaseName);

    const result = await pool.request()
      .input("WHAT", sql.VarChar, "TOP_GROWING_CUSTOMERS")
      .input("USERID", sql.VarChar, userId)
      .execute("A_SP_FOR_DASHBOARD_APP");

    res.json(result.recordset);

  } catch (err) {

    console.error(err);

    res.status(500).json({ error: err.message });

  }

});

router.post("/top-growing-customer-products", async (req, res) => {

    const { databaseName, userId, customerId } = req.body;

    try {

        const pool = await getPool(databaseName);

        const result = await pool.request()

            .input("WHAT", sql.VarChar, "TOP_GROWING_CUSTOMER_PRODUCTS")

            .input("USERID", sql.VarChar, userId)

            .input("CUSTOMERID", sql.VarChar, customerId)

            .execute("A_SP_FOR_DASHBOARD_APP");

        res.json(result.recordset);

    } catch (err) {

        console.error(err);

        res.status(500).json({
            error: err.message
        });

    }

});

router.post("/product-customer-insight", async (req, res) => {
  try {
    const {
      databaseName,
      userId,
      customerId,
      productId,
      bestMonthYear,
      bestMonthNo,
    } = req.body;

    const pool = await getPool(databaseName);

    const result = await pool
      .request()
      .input("WHAT", sql.VarChar(100), "PRODUCT_CUSTOMER_INSIGHT")
      .input("USERID", sql.VarChar(50), userId)
      .input("CUSTOMERID", sql.VarChar(50), customerId)
      .input("PRODUCTID", sql.VarChar(50), productId)
      .input("BESTMONTHYEAR", sql.Int, bestMonthYear)
      .input("BESTMONTHNO", sql.Int, bestMonthNo)
      .execute("A_SP_FOR_DASHBOARD_APP");

    console.log(result.recordsets);

    res.json(result.recordsets);
  } catch (err) {
    console.error("PRODUCT CUSTOMER INSIGHT ERROR:", err);

    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});

router.post("/customer-product-trend", async (req, res) => {

  try {

    const {
      databaseName,
      userId,
      customerId,
      productId,
      what,              // <-- Add this
    } = req.body;

    const pool = await getPool(databaseName);

    const result = await pool.request()

      .input("WHAT", sql.VarChar(100), what)   // <-- Use request value

      .input("USERID", sql.VarChar(50), userId)

      .input("CUSTOMERID", sql.VarChar(50), customerId)

      .input("PRODUCTID", sql.VarChar(50), productId)

      .execute("A_SP_FOR_DASHBOARD_APP");

    res.json(result.recordset);

  } catch (err) {

    console.error(err);

    res.status(500).json({
      message: err.message,
    });

  }

});

router.post("/product-customer-analysis", async (req, res) => {

  try {

    const {
      databaseName,
      userId,
      productId,
    } = req.body;

    const pool = await getPool(databaseName);

    const result = await pool.request()

      .input("WHAT", sql.VarChar(100), "PRODUCT_CUSTOMER_ANALYSIS")

      .input("USERID", sql.VarChar(50), userId)

      .input("PRODUCTID", sql.VarChar(50), productId)

      .execute("A_SP_FOR_DASHBOARD_APP");

    res.json(result.recordset);

  } catch (err) {

    console.error("PRODUCT CUSTOMER ANALYSIS :", err);

    res.status(500).json({
      success: false,
      message: err.message,
    });

  }

});

router.post("/customer-risk-score", async (req, res) => {
  try {

    const { databaseName, customerId } = req.body;

    const pool = await getPool(databaseName);

    const result = await pool.request()
      .input("WHAT", sql.VarChar, "CUSTOMER_RISK_SCORE")
      .input("CustomerID", sql.VarChar, customerId)
      .execute("A_SP_FOR_SRL_APP");

    res.json({
      success: true,
      data: result.recordset,
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message,
    });

  }
});

router.post("/customer-due-bills", async (req, res) => {
    try {

        const { databaseName, customerId } = req.body;

        if (!databaseName || !customerId) {
            return res.status(400).json({
                success: false,
                message: "databaseName and customerId are required."
            });
        }

        const pool = await getPool(databaseName);

        const result = await pool.request()
            .input("WHAT", sql.VarChar, "CUSTOMER_DUE_BILLS")
            .input("CustomerID", sql.VarChar, customerId)
            .execute("A_SP_FOR_SRL_APP");

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {

        console.error("Customer Due Bills Error:", err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
});

router.post("/customer-due-bills_dashboard", async (req, res) => {
  try {
    const { databaseName, customerUnq, what = "CUSTOMER_DUE_BILLS" } = req.body;
     const allowedWhat = [
  "CUSTOMER_DUE_BILLS",
  "CUSTOMER_ALL_BILLS"
];

    const pool = await getPool(databaseName);
   

    const result = await pool.request()
       .input("WHAT", sql.VarChar, what)
      .input("CUSTOMERUNQ", sql.VarChar, customerUnq)
      .execute("A_SP_FOR_DASHBOARD_APP");

    res.json({
      success: true,
      data: result.recordset,
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

router.post("/collection-history", async (req, res) => {
  try {
    const {
      databaseName,
      userId,
      customerunq
    } = req.body;

    const pool = await getPool(databaseName);

    const result = await pool.request()
      .input("WHAT", sql.VarChar, "COLLECTION_HISTORY")
      .input("CUSTOMERUNQ", sql.VarChar, customerunq)
      .execute("A_SP_FOR_DASHBOARD_APP");

    res.json(result.recordset);

  } catch (error) {
    console.error("COLLECTION HISTORY ERROR:", error);

    res.status(500).json({
      error: "Failed to fetch collection history"
    });
  }
});

// ============================================================
// DASHBOARD CHALLAN REPORT
// Loads only when user clicks Challans card
// ============================================================

router.post("/dashboard-challans", async (req, res) => {
  try {
    const {
      databaseName,
      userId
    } = req.body;

    console.log("======================================");
    console.log("DASHBOARD CHALLAN / ORDER BOOKING REQUEST");
    console.log("DATABASE =", databaseName);
    console.log("USER ID  =", userId);
    console.log("======================================");

    // ---------------------------------------------------------
    // VALIDATION
    // ---------------------------------------------------------

    if (!databaseName) {
      return res.status(400).json({
        success: false,
        message: "databaseName is required",
      });
    }

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "userId is required",
      });
    }

    // ---------------------------------------------------------
    // GET DATABASE POOL
    // ---------------------------------------------------------

    const pool = await getPool(databaseName);

    // ---------------------------------------------------------
    // EXECUTE DASHBOARD SP
    // ---------------------------------------------------------

    const result = await pool
      .request()

      .input(
        "WHAT",
        sql.NVarChar(100),
        "DASHBOARD_CHALLAN_REPORT"
      )

      .input(
        "USERID",
        sql.NVarChar(100),
        userId
      )

      .execute("A_SP_FOR_DASHBOARD_APP");

    // ---------------------------------------------------------
    // TWO RESULT SETS
    // ---------------------------------------------------------

    const challans =
      result.recordsets?.[0] ?? [];

    const orderBookings =
      result.recordsets?.[1] ?? [];

    // ---------------------------------------------------------
    // LOG RESULT
    // ---------------------------------------------------------

    console.log(
      "======================================"
    );

    console.log(
      "CHALLAN COUNT =",
      challans.length
    );

    console.log(
      "ORDER BOOKING COUNT =",
      orderBookings.length
    );

    console.log(
      "TOTAL RESULT SETS =",
      result.recordsets?.length ?? 0
    );

    console.log(
      "======================================"
    );

    // Optional debugging
    console.log(
      "FIRST CHALLAN =",
      challans[0]
    );

    console.log(
      "FIRST ORDER BOOKING =",
      orderBookings[0]
    );

    // ---------------------------------------------------------
    // RESPONSE
    // ---------------------------------------------------------

    return res.status(200).json({
      success: true,

      data: {
        challans: challans,
        orderBookings: orderBookings,
      },
    });

  } catch (error) {

    console.error(
      "======================================"
    );

    console.error(
      "DASHBOARD CHALLAN / ORDER BOOKING ERROR:",
      error
    );

    console.error(
      "======================================"
    );

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// ============================================================
// INVENTORY MANAGEMENT - USER WISE WAREHOUSES
// ============================================================

router.post("/inventory-warehouses", async (req, res) => {
  try {
    const {
      databaseName,
      userId
    } = req.body;

    console.log("======================================");
    console.log("INVENTORY WAREHOUSE REQUEST");
    console.log("Database:", databaseName);
    console.log("User ID:", userId);
    console.log("======================================");

    // Validation
    if (!databaseName) {
      return res.status(400).json({
        success: false,
        message: "databaseName is required"
      });
    }

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "userId is required"
      });
    }

    const pool = await getPool(databaseName);

    // Call stored procedure
    const result = await pool
      .request()
      .input(
        "WHAT",
        sql.NVarChar(50),
        "IMS_MOBILE_WAREHOUSE"
      )
      .input(
        "userid",
        sql.NVarChar(50),
        userId
      )
      .execute("A_SP_FOR_IMS_REPORT");

    console.log(
      "INVENTORY WAREHOUSES:",
      result.recordset
    );

    res.json({
      success: true,
      data: result.recordset
    });

  } catch (err) {

    console.error(
      "INVENTORY WAREHOUSE ERROR:",
      err
    );

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});


// ============================================================
// INVENTORY MANAGEMENT - SELECTED WAREHOUSE
// ============================================================

router.post("/inventory-management", async (req, res) => {
  try {
    const {
      databaseName,
      userId,
      warehouse
    } = req.body;

    console.log("======================================");
    console.log("INVENTORY MANAGEMENT REQUEST");
    console.log("Database:", databaseName);
    console.log("User ID:", userId);
    console.log("Warehouse:", warehouse);
    console.log("======================================");

    // Validation
    if (!databaseName) {
      return res.status(400).json({
        success: false,
        message: "databaseName is required"
      });
    }

   /*  if (!userId) {
      return res.status(400).json({
        success: false,
        message: "userId is required"
      });
    } */

    if (!warehouse) {
      return res.status(400).json({
        success: false,
        message: "warehouse is required"
      });
    }

    const pool = await getPool(databaseName);

    // Call stored procedure
    const result = await pool
      .request()
      .input(
        "WHAT",
        sql.NVarChar(50),
        "IMS_MOBILE"
      )
      .input(
        "WAREHOUSE",
        sql.NVarChar(200),
        warehouse
      )
     .input(
  "userid",
  sql.NVarChar(50),
  userId || null
)
      .execute("A_SP_FOR_IMS_REPORT");

    console.log(
      "INVENTORY DATA:",
      result.recordset
    );

    res.json({
      success: true,
      data: result.recordset
    });

  } catch (err) {

    console.error(
      "INVENTORY MANAGEMENT ERROR:",
      err
    );

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

router.post("/product-branch-analysis", async (req, res) => {
  try {
    const {
      databaseName,
      userId,
      productId,
    } = req.body;

    // ==========================================
    // VALIDATION
    // ==========================================

    if (!databaseName || !userId || !productId) {
      return res.status(400).json({
        success: false,
        message: "databaseName, userId and productId are required",
      });
    }

    const pool = await getPool(databaseName);

    // ==========================================
    // GET USER LEVEL
    // SM63_5 = USER ID
    // SM63_8 = LINK TO SM61.UNQID
    // SM61_9 = USER LEVEL
    // ==========================================

    const userResult = await pool
      .request()
      .input(
        "USERID",
        sql.VarChar(100),
        String(userId)
      )
      .query(`
        SELECT TOP 1
            SM63.SM63_5 AS USER_ID,
            TRY_CONVERT(INT, SM61.SM61_9) AS USER_LEVEL
        FROM SM63
        INNER JOIN SM61
            ON SM63.SM63_8 = SM61.UNQID
        WHERE SM63.SM63_5 = @USERID
      `);

    // ==========================================
    // USER NOT FOUND
    // ==========================================

    if (!userResult.recordset || userResult.recordset.length === 0) {
      return res.status(403).json({
        success: false,
        message: "User not found or unauthorized",
      });
    }

    const userLevel = userResult.recordset[0].USER_LEVEL;

    // ==========================================
    // ONLY LEVEL 1 & 2 ARE ALLOWED
    // ==========================================

    if (userLevel !== 1 && userLevel !== 2) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access Product Branch Analysis",
      });
    }

    // ==========================================
    // CALL IMS REPORT STORED PROCEDURE
    // ==========================================

    const result = await pool
      .request()
      .input(
        "WHAT",
        sql.VarChar(50),
        "PRODUCT_BRANCH_ANALYSIS"
      )
      .input(
        "PRODUCT_ID",
        sql.VarChar(100),
        String(productId)
      )
      .input(
        "USERID",
        sql.VarChar(100),
        String(userId)
      )
      .execute("A_SP_FOR_IMS_REPORT");

    // ==========================================
    // RESPONSE
    // ==========================================

    return res.status(200).json({
      success: true,
      data: result.recordset || [],
    });

  } catch (err) {
    console.error(
      "PRODUCT BRANCH ANALYSIS ERROR:",
      err
    );

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});


router.post("/customer-due-bills_whatsapp-click", async (req, res) => {
  try {
    const {
      databaseName,
      customerUnq,
      billNo,
      product,
      dueAmount,
      dueDate,
      invoiceDate,
      salespersonUserId,
    } = req.body || {};

    if (!databaseName || !customerUnq || !billNo) {
      return res.status(400).json({
        success: false,
        message: "Database, customer and bill number are required.",
      });
    }

    const pool = await getPool(databaseName);

    // Fetch the customer's phone number from SQL Server.
    const customerResult = await pool
      .request()
      .input("CustomerUnq", sql.UniqueIdentifier, customerUnq)
      .query(`
        SELECT TOP (1)
          SM19_20 AS CustomerPhone
        FROM dbo.SM19
        WHERE UNQID = @CustomerUnq;
      `);

    if (!customerResult.recordset?.length) {
      return res.status(404).json({
        success: false,
        message: "Customer was not found.",
      });
    }

    const rawPhone = String(
      customerResult.recordset[0].CustomerPhone || ""
    );

    let phone = rawPhone.replace(/\D/g, "");

    if (phone.startsWith("00")) {
      phone = phone.slice(2);
    }

    if (phone.length === 10) {
      phone = "91" + phone;
    } else if (phone.length === 11 && phone.startsWith("0")) {
      phone = "91" + phone.slice(1);
    }

    if (phone.length < 11 || phone.length > 15) {
      return res.status(400).json({
        success: false,
        message: "Customer mobile number is missing or invalid in SQL.",
      });
    }

    const amount = Number(dueAmount);

    if (dueAmount != null && !Number.isFinite(amount)) {
      return res.status(400).json({
        success: false,
        message: "Invalid due amount.",
      });
    }

    
const amountText =
  dueAmount == null
    ? "Outstanding Amount: Please contact us for details."
    : `Outstanding Amount: Rs. ${amount.toFixed(2)}`;

const message = [
  "Dear Customer,",
  "",
  "This is a gentle reminder regarding the outstanding.",
  `Invoice No: ${String(billNo)}`,
  `Product: ${String(product || "-")}`,
  amountText,
  `Due Date: ${String(dueDate || "-")}`,
  `Invoice Date: ${String(invoiceDate || "-")}`,
  "",
  "Thank you for trusting us as your channel partner to growth and for us to maintain prompt service and availability of material we request you to kindly make payments timely.",
  "",
  "Thank you, Guljag Sales Team",
].join("\n");


    // Save the click before returning the WhatsApp details.
    await pool
      .request()
      .input("CustomerUnq", sql.UniqueIdentifier, customerUnq)
      .input("CustomerPhone", sql.NVarChar(30), rawPhone)
      .input("BillNo", sql.NVarChar(100), String(billNo))
      .input("Product", sql.NVarChar(250), String(product || ""))
      .input(
        "DueAmount",
        sql.Decimal(18, 2),
        dueAmount == null ? null : amount
      )
      .input("DueDateText", sql.NVarChar(30), String(dueDate || ""))
      .input(
        "SalespersonUserId",
        sql.NVarChar(100),
        String(salespersonUserId || "")
      )
      .input("WhatsAppMessage", sql.NVarChar(sql.MAX), message)
      .query(`
        INSERT INTO dbo.SM_WHATSAPP_BILL_REMINDER_LOG
        (
          CUSTOMERUNQ,
          CUSTOMERPHONE,
          BILLNO,
          PRODUCT,
          DUEAMOUNT,
          DUEDATETEXT,
          SALESPERSONUSERID,
          WHATSAPPMESSAGE
        )
        VALUES
        (
          @CustomerUnq,
          @CustomerPhone,
          @BillNo,
          @Product,
          @DueAmount,
          @DueDateText,
          @SalespersonUserId,
          @WhatsAppMessage
        );
      `);

    console.log("WHATSAPP BILL REMINDER CLICK SAVED:", {
      customerUnq,
      billNo,
      salespersonUserId,
    });

    return res.json({
      success: true,
      phone,
      message,
    });
  } catch (error) {
    console.error("WHATSAPP BILL REMINDER ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Could not save the WhatsApp reminder click.",
    });
  }
});



module.exports = router;