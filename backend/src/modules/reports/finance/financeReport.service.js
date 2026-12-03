const { Op } = require("sequelize");

const Society = require("../../../modules/societies/society/society.model");

const Payment = require("../../../modules/financial/payment/payment.model");

const Invoice = require("../../../modules/financial/invoice/invoice.model");

const Reconciliation = require(
    "../../../modules/financial/reconciliation/reconciliation.model"
);

const LedgerAccount = require(
    "../../../modules/financial/ledger-account/ledgerAccount.model"
);

const Journal = require(
    "../../../modules/financial/journal/journal.model"
);

const Account = require(
    "../../../modules/financial/account/account.model"
);

const JournalLine = require(
    "../../../modules/financial/journal/journalLine.model"
);

const Resident = require(
    "../../../modules/residents/resident/resident.model"
);

const Unit = require(
    "../../../modules/societies/unit/unit.model"
);

const OwnerUnit = require(
    "../../../modules/residents/owner-unit/ownerUnit.model"
);

const {
    validateSocietyId,
    validateDateRange
} = require("./financeReport.validation");


/*
|--------------------------------------------------------------------------
| Helper
|--------------------------------------------------------------------------
*/

const buildDateFilter = (field, fromDate, toDate) => {

    const filter = {};

    if (fromDate && toDate) {
        filter[field] = {
            [Op.between]: [fromDate, toDate]
        };
    }
    else if (fromDate) {
        filter[field] = {
            [Op.gte]: fromDate
        };
    }
    else if (toDate) {
        filter[field] = {
            [Op.lte]: toDate
        };
    }

    return filter;
};


/*
|--------------------------------------------------------------------------
| Society Validation
|--------------------------------------------------------------------------
*/

const validateSociety = async (societyId) => {

    const society = await Society.findByPk(societyId);

    if (!society) {
        throw new Error("Society not found");
    }

    return society;
};


/*
|--------------------------------------------------------------------------
| 1. Bank Balance
|--------------------------------------------------------------------------
*/

const getBankBalance = async ({
    societyId,
    fromDate,
    toDate
}) => {

    validateSocietyId(societyId);

    validateDateRange(
        fromDate,
        toDate
    );

    await validateSociety(societyId);


    const where = {
        societyId,
        status: "RECONCILED",
        ...buildDateFilter(
            "transactionDate",
            fromDate,
            toDate
        )
    };


    const transactions =
        await Reconciliation.findAll({
            where,
            attributes: [
                "transactionType",
                "amount"
            ]
        });


    let totalCredit = 0;
    let totalDebit = 0;


    for (const transaction of transactions) {

        const amount =
            Number(transaction.amount) || 0;


        if (
            transaction.transactionType ===
            "CREDIT"
        ) {
            totalCredit += amount;
        }


        if (
            transaction.transactionType ===
            "DEBIT"
        ) {
            totalDebit += amount;
        }
    }


    const bankMovement =
        totalCredit - totalDebit;


    return {

        totalCredit:
            Number(totalCredit.toFixed(2)),

        totalDebit:
            Number(totalDebit.toFixed(2)),

        bankMovement:
            Number(bankMovement.toFixed(2)),

        transactionCount:
            transactions.length
    };
};


/*
|--------------------------------------------------------------------------
| 2. Collection
|--------------------------------------------------------------------------
*/

const getCollection = async ({
    societyId,
    fromDate,
    toDate
}) => {

    validateSocietyId(societyId);

    validateDateRange(
        fromDate,
        toDate
    );

    await validateSociety(societyId);


    const where = {

        societyId,

        status: {
            [Op.in]: [
                "SUCCESS",
                "VERIFIED"
            ]
        },

        ...buildDateFilter(
            "paymentDate",
            fromDate,
            toDate
        )
    };


    const payments =
        await Payment.findAll({
            where,
            attributes: [
                "amount",
                "paymentMethod",
                "paymentDate"
            ],
            order: [
                [
                    "paymentDate",
                    "ASC"
                ]
            ]
        });


    let totalCollection = 0;

    const byPaymentMethod = {};


    for (const payment of payments) {

        const amount =
            Number(payment.amount) || 0;


        totalCollection += amount;


        const method =
            payment.paymentMethod ||
            "UNKNOWN";


        if (!byPaymentMethod[method]) {
            byPaymentMethod[method] = 0;
        }


        byPaymentMethod[method] += amount;
    }


    for (const method of Object.keys(
        byPaymentMethod
    )) {

        byPaymentMethod[method] =
            Number(
                byPaymentMethod[method]
                    .toFixed(2)
            );
    }


    return {

        totalCollection:
            Number(
                totalCollection.toFixed(2)
            ),

        paymentCount:
            payments.length,

        byPaymentMethod
    };
};


/*
|--------------------------------------------------------------------------
| 3. Arrears
|--------------------------------------------------------------------------
*/

const getArrears = async ({
    societyId
}) => {

    validateSocietyId(societyId);

    await validateSociety(societyId);


    /*
     * Ledger accounts connected to a unit/member
     * are treated as resident/customer ledgers.
     *
     * CREDIT balance is considered outstanding
     * for this reporting layer.
     */

    const ledgers =
        await LedgerAccount.findAll({

            where: {
                societyId,

                isActive: true,

                [Op.or]: [
                    {
                        unitId: {
                            [Op.ne]: null
                        }
                    },
                    {
                        memberId: {
                            [Op.ne]: null
                        }
                    }
                ]
            },

            attributes: [
                "id",
                "unitId",
                "memberId",
                "ledgerCode",
                "ledgerName",
                "currentBalance",
                "balanceType"
            ]
        });


    let totalArrears = 0;

    let accountCount = 0;


    const accountDetails = [];


    for (const ledger of ledgers) {

        const balance =
            Number(
                ledger.currentBalance
            ) || 0;


        /*
         * Only CREDIT balances are counted
         * as outstanding in this first version.
         */

        if (
            ledger.balanceType ===
            "CREDIT" &&
            balance > 0
        ) {

            totalArrears += balance;

            accountCount++;


            accountDetails.push({

                ledgerId:
                    ledger.id,

                unitId:
                    ledger.unitId,

                memberId:
                    ledger.memberId,

                ledgerCode:
                    ledger.ledgerCode,

                ledgerName:
                    ledger.ledgerName,

                outstanding:
                    Number(
                        balance.toFixed(2)
                    )
            });
        }
    }


    return {

        totalArrears:
            Number(
                totalArrears.toFixed(2)
            ),

        accountCount,

        accounts:
            accountDetails
    };
};


/*
|--------------------------------------------------------------------------
| 4. Income vs Expense
|--------------------------------------------------------------------------
*/

const getIncomeExpense = async ({
    societyId,
    fromDate,
    toDate,
    includeRows = false,
    limit = 500
}) => {

    validateSocietyId(societyId);

    validateDateRange(
        fromDate,
        toDate
    );

    await validateSociety(societyId);


    const where = {

        societyId,

        status: "POSTED",

        ...buildDateFilter(
            "transactionDate",
            fromDate,
            toDate
        )
    };


    const journals =
        await Journal.findAll({

            where,

            attributes: [
                "id",
                "transactionDate",
                "totalDebit",
                "totalCredit"
            ],

            order: [
                [
                    "transactionDate",
                    "ASC"
                ]
            ]
        });


    const journalLines = await JournalLine.findAll({
        include: [
            {
                model: Journal,
                as: "journal",
                required: true,
                where,
                attributes: ["id", "transactionDate", "referenceType", "referenceId", "description", "journalNumber"]
            },
            {
                model: Account,
                as: "account",
                required: true,
                attributes: ["accountName", "accountType"]
            }
        ],
        order: [[{ model: Journal, as: "journal" }, "transactionDate", "ASC"], ["lineNumber", "ASC"]]
    });

    let totalIncome = 0;
    let totalExpense = 0;
    const journalRows = new Map();
    const transactionRows = [];
    const transactionKeys = new Set();

    for (const line of journalLines) {
        const accountType = String(line.account?.accountType || "").toUpperCase();
        const debit = Number(line.debitAmount) || 0;
        const credit = Number(line.creditAmount) || 0;
        const journal = line.journal;
        const referenceType = String(journal.referenceType || "").toUpperCase();
        const billedIncome = ["BILLING", "BILLING_PENALTY"].includes(referenceType);
        const paymentJournal = referenceType === "PAYMENT";
        if (accountType === "INCOME" && (!includeRows || (!billedIncome && !paymentJournal))) totalIncome += credit - debit;
        if (accountType === "EXPENSE") totalExpense += debit - credit;
        if (includeRows && ["INCOME", "EXPENSE"].includes(accountType)) {
            // Billing journals record the charge raised, while the Payment
            // record below records the money actually received. Include the
            // receipt only, otherwise a maintenance payment appears twice.
            if (billedIncome || paymentJournal) continue;
            const row = journalRows.get(journal.id) || {
                transactionDate: journal.transactionDate,
                transactionType: accountType,
                incomeSource: "",
                residentName: null,
                flat: null,
                paymentReference: null,
                paymentMethod: null,
                description: journal.description || line.description || "",
                incomeAmount: 0,
                expenseAmount: 0,
                status: "POSTED"
            };
            if (accountType === "INCOME") {
                row.incomeAmount += credit - debit;
                const sources = row.incomeSource ? row.incomeSource.split(", ") : [];
                if (!sources.includes(line.account.accountName)) sources.push(line.account.accountName);
                row.incomeSource = sources.join(", ");
            } else {
                row.expenseAmount += debit - credit;
            }
            if (row.transactionType !== accountType) row.transactionType = "INCOME / EXPENSE";
            journalRows.set(journal.id, row);
            transactionKeys.add(journal.id);
        }
    }

    if (includeRows) {
        for (const row of journalRows.values()) {
            row.incomeAmount = Number(row.incomeAmount.toFixed(2));
            row.expenseAmount = Number(row.expenseAmount.toFixed(2));
            transactionRows.push(row);
        }
    }

    const detailLimit = Math.max(1, Math.min(Number(limit) || 500, 5000));
    if (includeRows) {
        const paymentWhere = {
            societyId,
            status: { [Op.in]: ["SUCCESS", "VERIFIED"] },
            ...buildDateFilter("paymentDate", fromDate, toDate)
        };
        const payments = await Payment.findAll({
            where: paymentWhere,
            attributes: ["id", "invoiceId", "unitId", "memberId", "paymentReference", "paymentMethod", "amount", "paymentDate", "status", "journalId"],
            order: [["paymentDate", "ASC"], ["createdAt", "ASC"]],
            limit: 5000
        });
        const invoiceIds = [...new Set(payments.map((payment) => payment.invoiceId).filter(Boolean))];
        const invoices = invoiceIds.length ? await Invoice.findAll({
            where: { id: { [Op.in]: invoiceIds }, societyId },
            attributes: ["id", "memberId", "unitId", "invoiceNumber", "billingPeriod"]
        }) : [];
        const invoiceById = new Map(invoices.map((invoice) => [invoice.id, invoice]));
        const unitIds = [...new Set(payments.map((payment) => payment.unitId || invoiceById.get(payment.invoiceId)?.unitId).filter(Boolean))];
        const [units, ownerLinks] = await Promise.all([
            // Units are scoped through floors and do not have a society_id column.
            // These IDs come only from payments/invoices already scoped to this society.
            unitIds.length ? Unit.findAll({ where: { id: { [Op.in]: unitIds } }, attributes: ["id", "unitNumber"] }) : [],
            unitIds.length ? OwnerUnit.findAll({
                where: { societyId, unitId: { [Op.in]: unitIds }, status: "ACTIVE" },
                attributes: ["unitId", "ownerId", "ownershipType"]
            }) : []
        ]);
        const residentIds = [...new Set([
            ...payments.flatMap((payment) => [payment.memberId, invoiceById.get(payment.invoiceId)?.memberId]),
            ...ownerLinks.map((link) => link.ownerId)
        ].filter(Boolean))];
        const residents = residentIds.length ? await Resident.findAll({
            where: {
                societyId,
                [Op.or]: [
                    { id: { [Op.in]: residentIds } },
                    { userId: { [Op.in]: residentIds } }
                ]
            },
            attributes: ["id", "userId", "firstName", "middleName", "lastName", "displayName"]
        }) : [];
        const residentById = new Map(residents.map((resident) => [resident.id, resident]));
        const residentByUserId = new Map(residents.filter((resident) => resident.userId).map((resident) => [resident.userId, resident]));
        const unitById = new Map(units.map((unit) => [unit.id, unit]));
        const ownerByUnitId = new Map();
        for (const link of ownerLinks) {
            const existing = ownerByUnitId.get(link.unitId);
            if (!existing || (link.ownershipType === "PRIMARY_OWNER" && existing.ownershipType !== "PRIMARY_OWNER")) {
                ownerByUnitId.set(link.unitId, link);
            }
        }
        for (const payment of payments) {
            const invoice = invoiceById.get(payment.invoiceId);
            const unitId = payment.unitId || invoice?.unitId;
            const ownerId = ownerByUnitId.get(unitId)?.ownerId;
            const resident = residentById.get(payment.memberId)
                || residentByUserId.get(payment.memberId)
                || residentById.get(invoice?.memberId)
                || residentByUserId.get(invoice?.memberId)
                || residentById.get(ownerId);
            const residentName = resident?.displayName || [resident?.firstName, resident?.middleName, resident?.lastName].filter(Boolean).join(" ") || "Resident";
            const paymentRow = {
                transactionDate: payment.paymentDate,
                transactionType: payment.invoiceId ? "MAINTENANCE PAYMENT" : "RESIDENT PAYMENT",
                incomeSource: payment.invoiceId ? "Maintenance payment" : "Resident payment",
                residentName,
                flat: unitById.get(unitId)?.unitNumber || "Not linked",
                paymentReference: payment.paymentReference,
                paymentMethod: payment.paymentMethod,
                description: invoice?.billingPeriod
                    ? `Maintenance invoice ${invoice.invoiceNumber || ""} (${invoice.billingPeriod}) payment received`.trim()
                    : payment.invoiceId ? "Maintenance invoice payment received" : "Resident payment received",
                incomeAmount: Number((Number(payment.amount) || 0).toFixed(2)),
                expenseAmount: 0,
                status: payment.status
            };
            const journalRow = payment.journalId ? journalRows.get(payment.journalId) : null;
            if (journalRow) {
                Object.assign(journalRow, paymentRow);
                // A successful payment is the collected income record. Prefer
                // its amount to any income journal lines attached to the same
                // accounting transaction so the payment is counted once.
                journalRow.incomeAmount = paymentRow.incomeAmount;
            } else {
                transactionRows.push(paymentRow);
            }
            totalIncome += Number(payment.amount) || 0;
            transactionKeys.add(payment.journalId || payment.id);
        }
    }

    const rows = includeRows
        ? transactionRows.sort((a, b) => String(a.transactionDate).localeCompare(String(b.transactionDate))).slice(0, detailLimit)
        : undefined;
    const netMovement = totalIncome - totalExpense;


    return {

        totalIncome: Number(totalIncome.toFixed(2)),

        totalExpense: Number(totalExpense.toFixed(2)),

        netMovement:
            Number(
                netMovement.toFixed(2)
            ),

        journalCount:
            journals.length,

        transactionCount: includeRows ? transactionKeys.size : undefined,

        ...(includeRows ? { rows } : {}),

        classification: "POSTED_INCOME_AND_EXPENSE_ACCOUNT_LINES"
    };
};


/*
|--------------------------------------------------------------------------
| 5. Complete Finance Dashboard
|--------------------------------------------------------------------------
*/

const getFinanceDashboard = async ({
    societyId,
    fromDate,
    toDate
}) => {

    validateSocietyId(societyId);

    validateDateRange(
        fromDate,
        toDate
    );


    const [
        bankBalance,
        collection,
        arrears,
        incomeExpense
    ] = await Promise.all([

        getBankBalance({
            societyId,
            fromDate,
            toDate
        }),

        getCollection({
            societyId,
            fromDate,
            toDate
        }),

        getArrears({
            societyId
        }),

        getIncomeExpense({
            societyId,
            fromDate,
            toDate
        })

    ]);


    return {

        societyId,

        period: {
            fromDate:
                fromDate || null,

            toDate:
                toDate || null
        },

        bankBalance,

        collection,

        arrears,

        incomeExpense
    };
};


module.exports = {

    getBankBalance,

    getCollection,

    getArrears,

    getIncomeExpense,

    getFinanceDashboard

};
