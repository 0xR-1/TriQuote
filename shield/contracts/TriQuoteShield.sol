// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Minimal view of the SPACE ID Agent ID registry on BNB Chain
///         (0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F, ERC-721, non-transferable).
interface IAgentID {
    function balanceOf(address owner) external view returns (uint256);
}

/// @title TriQuote Shield
/// @notice An on-chain safety layer for AI agents that trade tokenized stocks on BNB Chain.
///         Every write is made by an Agent ID holder (one per person, non-transferable), so:
///           1. Shield settings   - each agent publishes the risk limits its trades must respect.
///           2. Check receipts    - each pre-trade route check TriQuote ran is recorded under the agent's identity.
///           3. Toxic reports     - one Agent ID = one report per token; a route reaching the threshold is flagged
///                                  for every agent. Fresh wallets cannot fake reports because they hold no Agent ID.
/// @dev    No owner, no admin, no upgrade, no pause, no payable function, no token approvals.
///         The contract never holds or moves user funds.
contract TriQuoteShield {
    enum Grade { SAFE, CAUTION, TOXIC, SUSPECT }

    struct Shield {
        uint16 maxPremiumBps; // highest premium over the reference price the agent accepts
        bool allowCaution;    // whether CAUTION-graded routes may be used
        bool set;
        uint40 updatedAt;
    }

    IAgentID public immutable agentId;

    /// @notice Reports needed (from distinct Agent ID holders) before a route token is flagged.
    uint32 public constant FLAG_THRESHOLD = 3;
    /// @notice Hard cap on a shield's premium tolerance (20%).
    uint16 public constant MAX_PREMIUM_CAP_BPS = 2000;
    /// @notice Tolerance used for agents that never published a shield (1.5%).
    uint16 public constant DEFAULT_MAX_PREMIUM_BPS = 150;

    mapping(address => Shield) private _shields;

    mapping(address => uint32) public checksBy;      // receipts recorded per agent
    mapping(address => uint32) public toxicCaughtBy; // TOXIC/SUSPECT routes an agent's checks blocked

    mapping(address => uint32) public reportCount;                   // route token => distinct reporters
    mapping(address => mapping(address => bool)) public hasReported; // route token => reporter => reported

    mapping(address => bool) public isMember; // has interacted at least once
    uint32 public memberCount;
    uint64 public totalChecks;
    uint64 public totalToxicBlocked;
    uint64 public totalReports;

    event MemberJoined(address indexed agent, uint32 memberNumber);
    event ShieldSet(address indexed agent, uint16 maxPremiumBps, bool allowCaution);
    event CheckRecorded(
        address indexed agent,
        address indexed token,
        Grade grade,
        int32 premiumBps,
        uint64 usdtInCents,
        bytes32 quoteHash
    );
    event ToxicReported(address indexed reporter, address indexed token, int32 premiumBps, bytes32 evidenceHash, uint32 count);
    event ReportRetracted(address indexed reporter, address indexed token, uint32 count);
    event RouteFlagged(address indexed token, uint32 count);

    error NotAgentIdHolder();
    error ZeroToken();
    error BadPremium();
    error AlreadyReported();
    error NotReported();

    constructor(address agentIdRegistry) {
        if (agentIdRegistry == address(0)) revert ZeroToken();
        agentId = IAgentID(agentIdRegistry);
    }

    modifier onlyAgentId() {
        if (agentId.balanceOf(msg.sender) == 0) revert NotAgentIdHolder();
        if (!isMember[msg.sender]) {
            isMember[msg.sender] = true;
            unchecked { ++memberCount; }
            emit MemberJoined(msg.sender, memberCount);
        }
        _;
    }

    // ------------------------------------------------------------------ writes

    /// @notice Publish your agent's shield: the limits TriQuote enforces before any route is used.
    function setShield(uint16 maxPremiumBps, bool allowCaution) external onlyAgentId {
        if (maxPremiumBps == 0 || maxPremiumBps > MAX_PREMIUM_CAP_BPS) revert BadPremium();
        _shields[msg.sender] = Shield(maxPremiumBps, allowCaution, true, uint40(block.timestamp));
        emit ShieldSet(msg.sender, maxPremiumBps, allowCaution);
    }

    /// @notice Record the result of a pre-trade route check under your Agent ID.
    /// @param token        route token that was quoted (e.g. SPYx)
    /// @param grade        TriQuote grade of the quote
    /// @param premiumBps   quote premium vs the reference price, in basis points (negative = discount)
    /// @param usdtInCents  order size in USDT cents
    /// @param quoteHash    keccak256 of the full quote JSON, so the receipt can be matched to off-chain data
    function recordCheck(address token, Grade grade, int32 premiumBps, uint64 usdtInCents, bytes32 quoteHash)
        external
        onlyAgentId
    {
        if (token == address(0)) revert ZeroToken();
        unchecked {
            ++checksBy[msg.sender];
            ++totalChecks;
            if (grade == Grade.TOXIC || grade == Grade.SUSPECT) {
                ++toxicCaughtBy[msg.sender];
                ++totalToxicBlocked;
            }
        }
        emit CheckRecorded(msg.sender, token, grade, premiumBps, usdtInCents, quoteHash);
    }

    /// @notice Report a route token as toxic. One report per Agent ID per token.
    /// @param evidenceHash keccak256 of the quote evidence (quoted price, reference price, reasons)
    function reportToxic(address token, int32 premiumBps, bytes32 evidenceHash) external onlyAgentId {
        if (token == address(0)) revert ZeroToken();
        if (hasReported[token][msg.sender]) revert AlreadyReported();
        hasReported[token][msg.sender] = true;
        uint32 count;
        unchecked {
            count = ++reportCount[token];
            ++totalReports;
        }
        emit ToxicReported(msg.sender, token, premiumBps, evidenceHash, count);
        if (count == FLAG_THRESHOLD) emit RouteFlagged(token, count);
    }

    /// @notice Withdraw your own report (for example after the route recovered).
    function retractReport(address token) external {
        if (!hasReported[token][msg.sender]) revert NotReported();
        hasReported[token][msg.sender] = false;
        uint32 count;
        unchecked { count = --reportCount[token]; }
        emit ReportRetracted(msg.sender, token, count);
    }

    // ------------------------------------------------------------------ views

    function isFlagged(address token) public view returns (bool) {
        return reportCount[token] >= FLAG_THRESHOLD;
    }

    /// @notice The shield that applies to `agent` (the default one if it never published its own).
    function shieldOf(address agent) public view returns (uint16 maxPremiumBps, bool allowCaution, bool custom, uint40 updatedAt) {
        Shield memory s = _shields[agent];
        if (!s.set) return (DEFAULT_MAX_PREMIUM_BPS, false, false, 0);
        return (s.maxPremiumBps, s.allowCaution, true, s.updatedAt);
    }

    /// @notice Whether `agent`'s shield lets it use a route, given TriQuote's grade and premium for it.
    /// @return allowed  true if the route may be used
    /// @return reason   0 ok, 1 toxic/suspect grade, 2 caution not allowed, 3 premium above limit, 4 flagged by Agent ID holders
    function routeAllowed(address agent, address token, Grade grade, int32 premiumBps)
        external
        view
        returns (bool allowed, uint8 reason)
    {
        if (grade == Grade.TOXIC || grade == Grade.SUSPECT) return (false, 1);
        (uint16 maxPremium, bool allowCaution,,) = shieldOf(agent);
        if (grade == Grade.CAUTION && !allowCaution) return (false, 2);
        if (premiumBps > int32(uint32(maxPremium))) return (false, 3);
        if (isFlagged(token)) return (false, 4);
        return (true, 0);
    }
}
