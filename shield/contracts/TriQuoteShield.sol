// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IAgentID {
    function balanceOf(address owner) external view returns (uint256);
}

contract TriQuoteShield {
    enum Grade { SAFE, CAUTION, TOXIC, SUSPECT }

    struct Shield {
        uint16 maxPremiumBps;
        bool allowCaution;
        bool set;
        uint40 updatedAt;
    }

    IAgentID public immutable agentId;

    uint32 public constant FLAG_THRESHOLD = 3;
    uint16 public constant MAX_PREMIUM_CAP_BPS = 2000;
    uint16 public constant DEFAULT_MAX_PREMIUM_BPS = 150;

    mapping(address => Shield) private _shields;

    mapping(address => uint32) public checksBy;
    mapping(address => uint32) public toxicCaughtBy;

    uint256 public constant REPORT_PERIOD = 7 days;

    mapping(address => mapping(uint256 => uint32)) public reportsInPeriod;
    mapping(address => mapping(address => uint256)) private _reportedPeriodPlusOne;

    mapping(address => bool) public isMember;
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

    function setShield(uint16 maxPremiumBps, bool allowCaution) external onlyAgentId {
        if (maxPremiumBps == 0 || maxPremiumBps > MAX_PREMIUM_CAP_BPS) revert BadPremium();
        _shields[msg.sender] = Shield(maxPremiumBps, allowCaution, true, uint40(block.timestamp));
        emit ShieldSet(msg.sender, maxPremiumBps, allowCaution);
    }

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

    function reportToxic(address token, int32 premiumBps, bytes32 evidenceHash) external onlyAgentId {
        if (token == address(0)) revert ZeroToken();
        if (hasReported(token, msg.sender)) revert AlreadyReported();
        uint256 period = currentPeriod();
        _reportedPeriodPlusOne[token][msg.sender] = period + 1;
        unchecked {
            ++reportsInPeriod[token][period];
            ++totalReports;
        }
        uint32 count = reportCount(token);
        emit ToxicReported(msg.sender, token, premiumBps, evidenceHash, count);
        if (count == FLAG_THRESHOLD) emit RouteFlagged(token, count);
    }

    function retractReport(address token) external {
        uint256 stored = _reportedPeriodPlusOne[token][msg.sender];
        if (!hasReported(token, msg.sender)) revert NotReported();
        _reportedPeriodPlusOne[token][msg.sender] = 0;
        unchecked { --reportsInPeriod[token][stored - 1]; }
        emit ReportRetracted(msg.sender, token, reportCount(token));
    }

    function currentPeriod() public view returns (uint256) {
        return block.timestamp / REPORT_PERIOD;
    }

    function reportCount(address token) public view returns (uint32) {
        uint256 period = currentPeriod();
        uint32 count = reportsInPeriod[token][period];
        if (period > 0) count += reportsInPeriod[token][period - 1];
        return count;
    }

    function hasReported(address token, address reporter) public view returns (bool) {
        uint256 stored = _reportedPeriodPlusOne[token][reporter];
        return stored != 0 && stored >= currentPeriod();
    }

    function isFlagged(address token) public view returns (bool) {
        return reportCount(token) >= FLAG_THRESHOLD;
    }

    function shieldOf(address agent) public view returns (uint16 maxPremiumBps, bool allowCaution, bool custom, uint40 updatedAt) {
        Shield memory s = _shields[agent];
        if (!s.set) return (DEFAULT_MAX_PREMIUM_BPS, false, false, 0);
        return (s.maxPremiumBps, s.allowCaution, true, s.updatedAt);
    }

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
