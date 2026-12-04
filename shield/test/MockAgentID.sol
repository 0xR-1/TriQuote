// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract MockAgentID {
    mapping(address => uint256) public balanceOf;

    function mint(address to) external {
        balanceOf[to] = 1;
    }
}
