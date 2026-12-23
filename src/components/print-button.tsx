"use client";
import { Button } from "./ui/button";
export const PrintButton = () => <Button onClick={() => window.print()}>Print or save as PDF</Button>;
