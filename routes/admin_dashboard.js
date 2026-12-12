const express = require("express");
const router = express.Router();

const sql = require("mssql");
const { getPool } = require("../config/db");
const sendNotification = require("../services/firebaseNotification");

router.post("/director-dashboard", async (req, res) => {
    try {

        const { databaseName } = req.body;

        const pool = await getPool(databaseName);

        const result = await pool.request()
            .input("WHAT", sql.VarChar, "DIRECTOR_DASHBOARD")
            .execute("A_SP_FOR_DASHBOARD_ADMIN");

        res.json(result.recordsets);

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

router.post("/director-sales-team", async (req, res) => {
    try {
        const { databaseName } = req.body;

        const pool = await getPool(databaseName);

        const result = await pool.request()
            .input(
                "WHAT",
                sql.VarChar,
                "DIRECTOR_SALES_TEAM"
            )
            .execute("A_SP_FOR_DASHBOARD_ADMIN");

        res.json(result.recordsets);

    } catch (err) {

        console.error(
            "DIRECTOR SALES TEAM ERROR:",
            err
        );

        res.status(500).json({
            error: err.message
        });
    }
});

router.post("/manufacturerwise-purchase", async (req, res) => {
    try {

        const {
            databaseName,
            period = "MONTH"
        } = req.body;


        const pool = await getPool(databaseName);


        const result = await pool.request()

            .input(
                "WHAT",
                sql.NVarChar(200),
                "MANUFACTURERWISE_PURCHASE"
            )

            .input(
                "PERIOD",
                sql.NVarChar(20),
                period
            )

            .execute("A_SP_FOR_DASHBOARD_ADMIN");


        res.json(result.recordset);


    } catch (error) {

        console.error(
            "Manufacturer purchase error:",
            error
        );


        res.status(500).json({
            success: false,
            message: "Failed to load manufacturer purchase"
        });

    }
});

router.post("/product-direct-customers", async (req, res) => {
    try {

        const {
            databaseName,
            productId,
            period
        } = req.body;

        const pool = await getPool(databaseName);

        const result = await pool.request()

            .input(
                "WHAT",
                sql.NVarChar(200),
                "PRODUCT_DIRECT_CUSTOMERS"
            )

            .input(
                "PRODUCTID",
                sql.NVarChar(100),
                productId
            )

            .input(
                "PERIOD",
                sql.NVarChar(20),
                period || "CURRENT"
            )

            .execute(
                "A_SP_FOR_DASHBOARD_ADMIN"
            );

        res.json(result.recordset);

    } catch (error) {

        console.error(
            "Product direct customers error:",
            error
        );

        res.status(500).json({
            success: false,
            message: "Failed to load direct customers"
        });
    }
});

// ============================================================
// SALES ANALYSIS
// ============================================================

router.post("/sales-analysis", async (req, res) => {

  try {

    const {
      databaseName,
      userId,
      period,
      fromDate,
      toDate,
      branchId = null,
     salespersonId = null,
       topProductsOffset = 0,
       topProductsLimit = 5,

  topCustomersOffset = 0,
  topCustomersLimit = 5,

  salespersonOffset = 0,
  salespersonLimit = 5
    } = req.body;


    console.log("=================================");
    console.log("SALES ANALYSIS");
    console.log("DATABASE =", databaseName);
    console.log("USER ID  =", userId);
    console.log("PERIOD   =", period);
    console.log("FROM     =", fromDate);
    console.log("TO       =", toDate);
    console.log("=================================");


    // ============================================================
    // VALIDATION
    // ============================================================

    if (!databaseName) {

      return res.status(400).json({
        success: false,
        message: "databaseName is required"
      });

    }


    // ============================================================
    // GET DATABASE POOL
    // ============================================================

    const pool = await getPool(databaseName);


    // ============================================================
    // COMMON STORED PROCEDURE EXECUTOR
    // ============================================================

   const executeSalesAnalysis = async (
  what,
  offset = 0,
  limit = 5
) => {

  console.log(
    `Executing A_SP_FOR_SALES_ANALYSIS -> ${what}`
  );

  console.log(
    `OFFSET = ${offset}, LIMIT = ${limit}`
  );

  const request = pool.request()

    .input(
      "WHAT",
      sql.NVarChar(50),
      what
    )

    .input(
      "USERID",
      sql.NVarChar(100),
      userId || ""
    )

    .input(
      "PERIOD",
      sql.NVarChar(20),
      period || "MONTH"
    )

    .input(
      "FROMDATE",
      sql.Date,
      fromDate || null
    )

    .input(
      "TODATE",
      sql.Date,
      toDate || null
    )

    .input(
      "OFFSET",
      sql.Int,
      Number(offset) || 0
    )

    .input(
  "BRANCHID",
  sql.UniqueIdentifier,
  branchId || null
)
.input(
  "SALESPERSONID",
  sql.UniqueIdentifier,
  salespersonId || null
)

    .input(
      "LIMIT",
      sql.Int,
      Number(limit) || 5
    );


  const result =
    await request.execute(
      "A_SP_FOR_SALES_ANALYSIS"
    );

  console.log(
    `${what} -> ${result.recordset?.length || 0} rows`
  );

  return result.recordset || [];
};

    // ============================================================
    // 1. SUMMARY
    // ============================================================

    const summary =
      await executeSalesAnalysis(
        "SUMMARY"
      );


    // ============================================================
    // 2. SALES TREND
    // ============================================================

    const salesTrend =
      await executeSalesAnalysis(
        "SALES_TREND"
      );


    // ============================================================
    // 3. CATEGORY SALES
    // ============================================================

    const categorySales =
      await executeSalesAnalysis(
        "CATEGORY_SALES"
      );


    // ============================================================
    // 4. TOP PRODUCTS
    // ============================================================

  const topProducts =
  await executeSalesAnalysis(
    "TOP_PRODUCTS",
    topProductsOffset,
    topProductsLimit
  );

    // ============================================================
    // 5. TOP CUSTOMERS
    // ============================================================

const topCustomers =
  await executeSalesAnalysis(
    "TOP_CUSTOMERS",
    topCustomersOffset,
    topCustomersLimit
  );

    // ============================================================
    // 6. SALESPERSON SALES
    // ============================================================

   const salespersonSales =
  await executeSalesAnalysis(
    "SALESPERSON_SALES",
    salespersonOffset,
    salespersonLimit
  );


    // ============================================================
    // 7. BRANCH SALES
    // ============================================================

    const branchSales =
      await executeSalesAnalysis(
        "BRANCH_SALES"
      );


    // ============================================================
    // FINAL RESPONSE
    // ============================================================

    return res.json({

      success: true,

      summary:
        summary.length > 0
          ? summary[0]
          : {},

      salesTrend:
        salesTrend,

      categorySales:
        categorySales,

      topProducts:
        topProducts,

      topCustomers:
        topCustomers,

      salespersonSales:
        salespersonSales,

      branchSales:
        branchSales

    });

  }


  catch (err) {

    console.error(
      "================================="
    );

    console.error(
      "SALES ANALYSIS ERROR"
    );

    console.error(
      err
    );

    console.error(
      "================================="
    );


    return res.status(500).json({

      success: false,

      message:
        err.message ||
        "Failed to load sales analysis"

    });

  }

});

// ============================================================
// PAGED SALES ANALYSIS
// Used by Show More buttons
// ============================================================

router.post("/sales-analysis/paged", async (req, res) => {
  try {
    const {
      databaseName,
      userId,
      period = "MONTH",
      fromDate,
      toDate,
      branchId = null,
      salespersonId = null,
      what,
      offset = 0,
      limit = 5,
      productUnqid = null,
    } = req.body;

    console.log("=================================");
    console.log("PAGED SALES ANALYSIS");
    console.log("DATABASE      =", databaseName);
    console.log("USER ID       =", userId);
    console.log("PERIOD        =", period);
    console.log("WHAT          =", what);
    console.log("PRODUCT UNQID =", productUnqid);
    console.log("OFFSET        =", offset);
    console.log("LIMIT         =", limit);
    console.log("FROM          =", fromDate);
    console.log("TO            =", toDate);
    console.log("BRANCH        =", branchId);
    console.log("SALESPERSON   =", salespersonId);
    console.log("=================================");

    // Validate required fields
    if (!databaseName) {
      return res.status(400).json({
        success: false,
        message: "databaseName is required",
      });
    }

    if (!what) {
      return res.status(400).json({
        success: false,
        message: "what is required",
      });
    }

    // Existing sections plus product customer comparison
    const allowedWhat = [
      "TOP_PRODUCTS",
      "TOP_CUSTOMERS",
      "SALESPERSON_SALES",
      "PRODUCT_CUSTOMERS",
    ];

    if (!allowedWhat.includes(what)) {
      return res.status(400).json({
        success: false,
        message: "Invalid sales analysis section",
      });
    }

    // Product ID is required only for product comparison
    if (what === "PRODUCT_CUSTOMERS" && !productUnqid) {
      return res.status(400).json({
        success: false,
        message: "productUnqid is required for PRODUCT_CUSTOMERS",
      });
    }

    // Validate product ID before sending it as a SQL GUID
    const guidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (productUnqid && !guidPattern.test(productUnqid)) {
      return res.status(400).json({
        success: false,
        message: "productUnqid must be a valid GUID",
      });
    }

    const pool = await getPool(databaseName);

    const safeOffset = Math.max(
      0,
      Math.floor(Number(offset) || 0)
    );

    const requestedLimit = Math.floor(Number(limit) || 5);

    const safeLimit = Math.min(
      100,
      Math.max(1, requestedLimit)
    );

    const request = pool.request()
      .input("WHAT", sql.NVarChar(50), what)
      .input("USERID", sql.NVarChar(100), userId || "")
      .input("PERIOD", sql.NVarChar(20), period)
      .input("FROMDATE", sql.Date, fromDate || null)
      .input("TODATE", sql.Date, toDate || null)
      .input("BRANCHID", sql.UniqueIdentifier, branchId || null)
      .input(
        "SALESPERSONID",
        sql.UniqueIdentifier,
        salespersonId || null
      )
      .input("OFFSET", sql.Int, safeOffset)
      .input("LIMIT", sql.Int, safeLimit)
      .input(
        "PRODUCTUNQID",
        sql.UniqueIdentifier,
        productUnqid || null
      );

    console.log(
      `Executing A_SP_FOR_SALES_ANALYSIS -> ${what}`
    );

    const result = await request.execute(
      "A_SP_FOR_SALES_ANALYSIS"
    );

    const rows = result.recordset || [];

    console.log(`${what} -> ${rows.length} rows returned`);

    return res.json({
      success: true,
      what,
      offset: safeOffset,
      limit: safeLimit,
      count: rows.length,
      data: rows,
    });
  } catch (err) {
    console.error("PAGED SALES ANALYSIS ERROR:", err);

    return res.status(500).json({
      success: false,
      message: err.message ||
        "Failed to load paged sales analysis",
    });
  }
});


router.post("/sales-analysis/paged", async (req, res) => {
  try {
    const {
      databaseName,
      userId,
      period = "MONTH",
      fromDate,
      toDate,
      branchId = null,
      salespersonId = null,
      what,
      offset = 0,
      limit = 5,
      productUnqid = null,
    } = req.body;

    console.log("=================================");
    console.log("PAGED SALES ANALYSIS");
    console.log("DATABASE      =", databaseName);
    console.log("USER ID       =", userId);
    console.log("PERIOD        =", period);
    console.log("WHAT          =", what);
    console.log("PRODUCT UNQID =", productUnqid);
    console.log("OFFSET        =", offset);
    console.log("LIMIT         =", limit);
    console.log("FROM          =", fromDate);
    console.log("TO            =", toDate);
    console.log("BRANCH        =", branchId);
    console.log("SALESPERSON   =", salespersonId);
    console.log("=================================");

    // Validate required fields
    if (!databaseName) {
      return res.status(400).json({
        success: false,
        message: "databaseName is required",
      });
    }

    if (!what) {
      return res.status(400).json({
        success: false,
        message: "what is required",
      });
    }

    // Existing sections plus product customer comparison
    const allowedWhat = [
      "TOP_PRODUCTS",
      "TOP_CUSTOMERS",
      "SALESPERSON_SALES",
      "PRODUCT_CUSTOMERS",
    ];

    if (!allowedWhat.includes(what)) {
      return res.status(400).json({
        success: false,
        message: "Invalid sales analysis section",
      });
    }

    // Product ID is required only for product comparison
    if (what === "PRODUCT_CUSTOMERS" && !productUnqid) {
      return res.status(400).json({
        success: false,
        message: "productUnqid is required for PRODUCT_CUSTOMERS",
      });
    }

    // Validate product ID before sending it as a SQL GUID
    const guidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (productUnqid && !guidPattern.test(productUnqid)) {
      return res.status(400).json({
        success: false,
        message: "productUnqid must be a valid GUID",
      });
    }

    const pool = await getPool(databaseName);

    const safeOffset = Math.max(
      0,
      Math.floor(Number(offset) || 0)
    );

    const requestedLimit = Math.floor(Number(limit) || 5);

    const safeLimit = Math.min(
      100,
      Math.max(1, requestedLimit)
    );

    const request = pool.request()
      .input("WHAT", sql.NVarChar(50), what)
      .input("USERID", sql.NVarChar(100), userId || "")
      .input("PERIOD", sql.NVarChar(20), period)
      .input("FROMDATE", sql.Date, fromDate || null)
      .input("TODATE", sql.Date, toDate || null)
      .input("BRANCHID", sql.UniqueIdentifier, branchId || null)
      .input(
        "SALESPERSONID",
        sql.UniqueIdentifier,
        salespersonId || null
      )
      .input("OFFSET", sql.Int, safeOffset)
      .input("LIMIT", sql.Int, safeLimit)
      .input(
        "PRODUCTUNQID",
        sql.UniqueIdentifier,
        productUnqid || null
      );

    console.log(
      `Executing A_SP_FOR_SALES_ANALYSIS -> ${what}`
    );

    const result = await request.execute(
      "A_SP_FOR_SALES_ANALYSIS"
    );

    const rows = result.recordset || [];

    console.log(`${what} -> ${rows.length} rows returned`);

    return res.json({
      success: true,
      what,
      offset: safeOffset,
      limit: safeLimit,
      count: rows.length,
      data: rows,
    });
  } catch (err) {
    console.error("PAGED SALES ANALYSIS ERROR:", err);

    return res.status(500).json({
      success: false,
      message: err.message ||
        "Failed to load paged sales analysis",
    });
  }
});


// Branch dropdown options for Sales Analysis
router.post("/sales-analysis-branches", async (req, res) => {
  try {
    const { databaseName } = req.body;
    if (!databaseName) {
      return res.status(400).json({ success: false, message: "databaseName is required" });
    }

    const pool = await getPool(databaseName);
    const result = await pool.request().query(`
      SELECT DISTINCT
        SM1002.SM1002_5 AS BRANCHID,
        SM1002.SM1002_7 AS BRANCH
      FROM SM1002
      WHERE SM1002.SM1002_5 IS NOT NULL
        AND LTRIM(RTRIM(ISNULL(SM1002.SM1002_7, ''))) <> ''
      ORDER BY SM1002.SM1002_7;
    `);

    return res.json({ success: true, data: result.recordset || [] });
  } catch (error) {
    console.error("/sales-analysis-branches error:", error);
    return res.status(500).json({ success: false, message: "Unable to load branches" });
  }
});

// Salesperson dropdown options for Sales Analysis
router.post("/sales-analysis-salespersons", async (req, res) => {
  try {
    const { databaseName } = req.body;
    if (!databaseName) {
      return res.status(400).json({ success: false, message: "databaseName is required" });
    }

    const pool = await getPool(databaseName);
    const result = await pool.request().query(`
      SELECT DISTINCT
        SM502.UNQID AS SALESPERSONID,
        SM502.SM502_4 AS SALESPERSON
      FROM SM502
      WHERE SM502.UNQID IS NOT NULL
        AND LTRIM(RTRIM(ISNULL(SM502.SM502_4, ''))) <> ''
      ORDER BY SM502.SM502_4;
    `);

    return res.json({ success: true, data: result.recordset || [] });
  } catch (error) {
    console.error("/sales-analysis-salespersons error:", error);
    return res.status(500).json({ success: false, message: "Unable to load salespersons" });
  }
});

// ============================================================
// DIRECTOR CUSTOMER LIST
// ============================================================

router.post("/director-customer-list", async (req, res) => {
  try {

    const {
      databaseName,
      userId,
      period,
      fromDate,
      toDate,
    } = req.body;

    const pool = await getPool(databaseName);

    const result = await pool
      .request()

      .input(
        "WHAT",
        sql.NVarChar(50),
        "DIRECTOR_CUSTOMER_LIST"
      )

      .input(
        "USERID",
        sql.NVarChar(100),
        userId || ""
      )

      .input(
        "PERIOD",
        sql.NVarChar(20),
        period || "MONTH"
      )

      .input(
        "FROMDATE",
        sql.Date,
        fromDate || null
      )

      .input(
        "TODATE",
        sql.Date,
        toDate || null
      )

      .execute("A_SP_FOR_SALES_ANALYSIS");

    res.json(result.recordset);

  } catch (err) {

    console.error(
      "DIRECTOR CUSTOMER LIST ERROR:",
      err
    );

    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});

// ============================================================
// DIRECTOR CUSTOMER PRODUCTS
// ============================================================

router.post("/director-customer-products", async (req, res) => {
  try {

    const {
      databaseName,
      userId,
      period,
      customerId,
      fromDate,
      toDate,
    } = req.body;

    if (!customerId) {
      return res.status(400).json({
        success: false,
        message: "customerId is required",
      });
    }

    const pool = await getPool(databaseName);

    const result = await pool
      .request()

      .input(
        "WHAT",
        sql.NVarChar(50),
        "DIRECTOR_CUSTOMER_PRODUCTS"
      )

      .input(
        "USERID",
        sql.NVarChar(100),
        userId || ""
      )

      .input(
        "PERIOD",
        sql.NVarChar(20),
        period || "MONTH"
      )

      .input(
        "FROMDATE",
        sql.Date,
        fromDate || null
      )

      .input(
        "TODATE",
        sql.Date,
        toDate || null
      )

      .input(
        "CUSTOMERUNQID",
        sql.UniqueIdentifier,
        customerId
      )

      .execute("A_SP_FOR_SALES_ANALYSIS");

    res.json(result.recordset);

  } catch (err) {

    console.error(
      "DIRECTOR CUSTOMER PRODUCTS ERROR:",
      err
    );

    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});

// ============================================================
// DIRECTOR PRODUCT LIST
// ============================================================

router.post("/director-product-list", async (req, res) => {
  try {

    const {
      databaseName,
      userId,
      period,
      fromDate,
      toDate,
    } = req.body;

    const pool = await getPool(databaseName);

    const result = await pool
      .request()

      .input(
        "WHAT",
        sql.NVarChar(50),
        "DIRECTOR_PRODUCT_LIST"
      )

      .input(
        "USERID",
        sql.NVarChar(100),
        userId || ""
      )

      .input(
        "PERIOD",
        sql.NVarChar(20),
        period || "MONTH"
      )

      .input(
        "FROMDATE",
        sql.Date,
        fromDate || null
      )

      .input(
        "TODATE",
        sql.Date,
        toDate || null
      )

      .execute("A_SP_FOR_SALES_ANALYSIS");

    res.json(result.recordset);

  } catch (err) {

    console.error(
      "DIRECTOR PRODUCT LIST ERROR:",
      err
    );

    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});

router.post("/director-product-branch-detail", async (req, res) => {
  try {
    const {
      databaseName,
      userId,
      period,
      productId,
      fromDate,
      toDate,
    } = req.body;

    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "productId is required",
      });
    }

    const pool = await getPool(databaseName);

    const result = await pool
      .request()

      .input(
        "WHAT",
        sql.NVarChar(50),
        "DIRECTOR_PRODUCT_BRANCH_DETAIL"
      )

      .input(
        "USERID",
        sql.NVarChar(100),
        userId || ""
      )

      .input(
        "PERIOD",
        sql.NVarChar(20),
        period || "MONTH"
      )

      .input(
        "FROMDATE",
        sql.Date,
        fromDate || null
      )

      .input(
        "TODATE",
        sql.Date,
        toDate || null
      )

      .input(
        "PRODUCTUNQID",
        sql.UniqueIdentifier,
        productId
      )

      .execute("A_SP_FOR_SALES_ANALYSIS");

    res.json(result.recordset);

  } catch (err) {
    console.error(
      "DIRECTOR PRODUCT BRANCH DETAIL ERROR:",
      err
    );

    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});


router.post('/purchase-analysis', async (req, res) => {
  try {
    const { databaseName, productId, supplierId, period, dashboardDate, fromDate, toDate } = req.body;

    if (!databaseName) {
      return res.status(400).json({ error: 'databaseName is required' });
    }
    if (!productId) {
      return res.status(400).json({ error: 'productId is required' });
    }
    if ((period || '').toUpperCase() === 'CUSTOM' && (!fromDate || !toDate)) {
      return res.status(400).json({ error: 'fromDate and toDate are required for CUSTOM period' });
    }

    const pool = await getPool(databaseName);
    const request = pool.request()
      .input('WHAT', sql.NVarChar(50), 'PRODUCT_PURCHASE_ANALYSIS')
      .input('PERIOD', sql.NVarChar(20), period || 'MONTH')
      .input('PRODUCTID', sql.UniqueIdentifier, productId)
      .input('DashboardDate', sql.Date, dashboardDate || new Date())
      .input('SUPPLIERID', sql.UniqueIdentifier, supplierId || null)
      .input('FromDate', sql.Date, fromDate || null)
      .input('ToDate', sql.Date, toDate || null);

    const result = await request.execute('A_SP_FOR_PURCHASE_ANALYSIS');
    res.json(result.recordsets);
  } catch (error) {
    console.error('Purchase analysis error:', error);
    res.status(500).json({
      error: 'Failed to load purchase analysis',
      details: error.message
    });
  }
});

router.post("/today-sales-profit", async (req, res) => {
  try {
    const {
      databaseName,
      fromDate,
      toDate,
    } = req.body;

    if (!databaseName) {
      return res.status(400).json({
        error: "databaseName is required",
      });
    }

    if (!fromDate || !toDate) {
      return res.status(400).json({
        error: "fromDate and toDate are required",
      });
    }

    const pool = await getPool(databaseName);

    const result = await pool
      .request()
      .input(
        "WHAT",
        sql.VarChar,
        "TODAY_SALES_PROFIT"
      )
      .input(
        "FROMDATE",
        sql.Date,
        fromDate
      )
      .input(
        "TODATE",
        sql.Date,
        toDate
      )
      .execute("A_SP_FOR_DASHBOARD_ADMIN");

    return res.json(result.recordsets);

  } catch (error) {
    console.error(
      "TODAY SALES PROFIT ERROR:",
      error
    );

    return res.status(500).json({
      error: error.message,
    });
  }
});




router.post("/director-outstanding", async (req, res) => {
  try {
    const { databaseName, what } = req.body;

    if (!databaseName) {
      return res.status(400).json({
        success: false,
        error: "databaseName is required",
      });
    }

    const allowedWhatValues = [
      "DIRECTOR_OUTSTANDING",
      "DIRECTOR_TOTALOUTSTANDING",
    ];

    const selectedWhat = what || "DIRECTOR_OUTSTANDING";

    if (!allowedWhatValues.includes(selectedWhat)) {
      return res.status(400).json({
        success: false,
        error: "Invalid outstanding type",
      });
    }

    console.log("======================================");
    console.log("DIRECTOR OUTSTANDING API");
    console.log("DATABASE:", databaseName);
    console.log("WHAT:", selectedWhat);
    console.log("======================================");

    const pool = await getPool(databaseName);

    const result = await pool
      .request()
      .input("WHAT", sql.VarChar, selectedWhat)
      .execute("A_SP_FOR_DASHBOARD_ADMIN");

    return res.json(result.recordsets);

  } catch (error) {
    console.error("DIRECTOR OUTSTANDING ERROR:", error);

    return res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});


router.post("/director-outstanding-poke", async (req, res) => {
  try {

    const {
      databaseName,
      customerUnq,
      customerName,
      salespersonUserId,
      totalDueAmount,
      dueDays,
    } = req.body;

    if (!databaseName) {
      return res.status(400).json({
        success: false,
        message: "databaseName is required",
      });
    }

    if (!customerUnq) {
      return res.status(400).json({
        success: false,
        message: "customerUnq is required",
      });
    }

    if (!salespersonUserId) {
      return res.status(400).json({
        success: false,
        message: "salespersonUserId is required",
      });
    }

    const pool = await getPool(databaseName);

    // =========================================================
    // FORMAT AMOUNT
    // =========================================================

    const amount = Number(totalDueAmount || 0);

    let amountText;

    if (amount >= 10000000) {

      amountText =
        `₹ ${(amount / 10000000).toFixed(2)} Cr`;

    } else if (amount >= 100000) {

      amountText =
        `₹ ${(amount / 100000).toFixed(2)} L`;

    } else if (amount >= 1000) {

      amountText =
        `₹ ${(amount / 1000).toFixed(2)} K`;

    } else {

      amountText =
        `₹ ${amount.toFixed(0)}`;
    }

    // =========================================================
    // NOTIFICATION MESSAGE
    // =========================================================

    const title = "Collection Required";

    const message =
      `Please collect ${amountText} from ` +
      `${customerName}. Outstanding is ` +
      `${dueDays} days old.`;

    console.log(
      "Poke Target User:",
      salespersonUserId
    );

    console.log(
      "Customer:",
      customerName
    );

    console.log(
      "Outstanding:",
      amountText
    );

    // =========================================================
    // SAVE NOTIFICATION IN DATABASE
    // =========================================================

    await pool
      .request()

      .input(
        "USERID",
        sql.VarChar,
        salespersonUserId
      )

      .input(
        "TITLE",
        sql.VarChar,
        title
      )

      .input(
        "MESSAGE",
        sql.NVarChar,
        message
      )

      .input(
        "REFERENCEID",
        sql.VarChar,
        customerUnq
      )

      .input(
        "DATABASENAME",
        sql.VarChar,
        databaseName
      )

      .query(`
        INSERT INTO APP_NOTIFICATION
        (
          USERID,
          TITLE,
          MESSAGE,
          REFERENCEID,
          DATABASENAME
        )
        VALUES
        (
          @USERID,
          @TITLE,
          @MESSAGE,
          @REFERENCEID,
          @DATABASENAME
        )
      `);

    // =========================================================
    // GET SALESPERSON DEVICE TOKEN
    // =========================================================

    const companyPool = await getPool();

    const tokenResult = await companyPool
      .request()

      .input(
        "userId",
        sql.VarChar,
        salespersonUserId
      )

      .query(`
        SELECT DEVICETOKEN
        FROM APP_DEVICE_TOKEN
        WHERE USERID = @userId
      `);

    // =========================================================
    // SEND PUSH NOTIFICATION
    // =========================================================

    if (tokenResult.recordset.length > 0) {

      const token =
        tokenResult.recordset[0].DEVICETOKEN;

      if (token) {

        await sendNotification(
          token,
          title,
          message
        );

        console.log(
          "Poke notification sent successfully"
        );

      } else {

        console.log(
          "Salesperson device token is empty"
        );
      }

    } else {

      console.log(
        "Salesperson device token not found:",
        salespersonUserId
      );
    }

    // =========================================================
    // RESPONSE
    // =========================================================

    return res.json({
      success: true,
      message: "Collection alert sent successfully",
    });

  } catch (err) {

    console.error(
      "DIRECTOR OUTSTANDING POKE ERROR:",
      err
    );

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});


router.post('/admin-customer-health-details', async (req, res) => {
  try {
    const { databaseName, type } = req.body;

    console.log('====================================');
    console.log('ADMIN CUSTOMER HEALTH DETAILS');
    console.log('Database:', databaseName);
    console.log('Filter:', type);
    console.log('====================================');

    if (!databaseName || !type) {
      return res.status(400).json({
        success: false,
        message: 'databaseName and type are required',
      });
    }

    const allowedTypes = [
      'NEW',
      'REPEAT',
      'KEY',
      'TOP',
      'RETENTION',
      'LOST',
    ];

    const selectedType = String(type).trim().toUpperCase();

    if (!allowedTypes.includes(selectedType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer health filter',
      });
    }

    const pool = await getPool(databaseName);

    const result = await pool.request()
      .input(
        'WHAT',
        sql.NVarChar(200),
        'ADMIN_CUSTOMER_HEALTH_DETAILS'
      )
      .input(
        'TYPE',
        sql.NVarChar(20),
        selectedType
      )
      .execute('dbo.A_SP_FOR_DASHBOARD_ADMIN');

    console.log(
      'Admin customers returned:',
      result.recordset?.length ?? 0
    );

    return res.status(200).json({
      success: true,
      customers: result.recordset ?? [],
    });
  } catch (error) {
    console.error('ADMIN CUSTOMER HEALTH ERROR:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to load admin customer health details',
      error: error.message,
    });
  }
});



router.post("/customer-product-potential", async (req, res) => {
  try {
    const {
      databaseName,
      userId,
      productUnqid,
      customerUnqid,
      period,
      branchId,
      salespersonId,
      fromDate,
      toDate,
    } = req.body;

    // Validate required parameters
    if (!databaseName || !productUnqid || !customerUnqid) {
      return res.status(400).json({
        success: false,
        message:
          "databaseName, productUnqid and customerUnqid are required.",
      });
    }

    console.log("======================================");
    console.log("CUSTOMER PRODUCT POTENTIAL API");
    console.log("DATABASE:", databaseName);
    console.log("USER ID:", userId);
    console.log("PRODUCT ID:", productUnqid);
    console.log("CUSTOMER ID:", customerUnqid);
    console.log("PERIOD:", period);
    console.log("BRANCH ID:", branchId);
    console.log("SALESPERSON ID:", salespersonId);
    console.log("======================================");

    const pool = await getPool(databaseName);

    const request = pool.request();

    request
      .input("WHAT", sql.NVarChar(50), "CUSTOMER_PRODUCT_POTENTIAL")
      .input("USERID", sql.NVarChar(100), userId || "")
      .input("PERIOD", sql.NVarChar(20), period || "YEAR")
      .input(
        "PRODUCTUNQID",
        sql.UniqueIdentifier,
        productUnqid
      )
      .input(
        "CUSTOMERUNQID",
        sql.UniqueIdentifier,
        customerUnqid
      )
      .input(
        "BRANCHID",
        sql.UniqueIdentifier,
        branchId || null
      )
      .input(
        "SALESPERSONID",
        sql.UniqueIdentifier,
        salespersonId || null
      )
      .input("FROMDATE", sql.Date, fromDate || null)
      .input("TODATE", sql.Date, toDate || null);

    const result = await request.execute(
      "A_SP_FOR_SALES_ANALYSIS"
    );

    console.log(
      "CUSTOMER POTENTIAL ROWS:",
      result.recordset?.length ?? 0
    );

    res.json(result.recordset ?? []);
  } catch (err) {
    console.error("CUSTOMER PRODUCT POTENTIAL ERROR:", err);

    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});


module.exports = router;