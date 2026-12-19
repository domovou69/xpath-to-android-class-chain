package example;

import io.appium.java_client.pagefactory.*;
import org.openqa.selenium.By;

public class Calls {
  // By.xpath("//android.widget.Button[@text='in a comment']")
  private final By title = By.xpath("//android.widget.TextView[@text='Title']");
  private final By old = MobileBy.xpath("//android.widget.Button[@text=\"OK\"]");
  private final String constant = "//android.widget.Button[@text='constant']";

  @AndroidFindBy(xpath = "//a.List/a.Row")
  private WebElement one;

  @AndroidFindBy(xpath = "//a.List/a.Row")
  private List<WebElement> many;

  @AndroidFindBys({@AndroidBy(xpath = "//a.List"), @AndroidBy(xpath = "//a.Row")})
  private WebElement chained;

  @AndroidFindBy(id = "x", priority = 1) @iOSXCUITFindBy(xpath = "//*[@name='x']")
  private WebElement ios;

  @AndroidFindBy(xpath = "//*[@text='Saved']")
  private WebElement savedToast;

  @FindBy(xpath = "//a.Button[@text='Selenium']")
  private WebElement selenium;

  void calls(String name, int i) {
    driver.findElement(By.xpath("//a.List/a.Row")).click();
    driver.findElements(By.xpath("//a.List/a.Row"));
    driver.findElement(org.openqa.selenium.By.xpath("//a.Button"));
    wait.until(ExpectedConditions.visibilityOfElementLocated(By.xpath("//a.List/a.Row")));
    driver.findElement(By.id("list")).findElement(By.xpath(".//a.Row"));
    WebElement row = driver.findElement(By.id("row"));
    row.findElement(By.xpath("./a.Row"));
    row.findElement(By.xpath("//a.Row"));
    item.findElement(By.xpath("//a.Row"));
    driver.findElement(By.xpath("//a.Row[@text='" + name + "']/a.Cell"));
    driver.findElement(By.xpath("//a.Row[@text='a' "
        + "and @enabled='true']"));
    driver.findElement(By.xpath("(//a.Row)[" + (i + 1) + "]"));
    driver.findElement(By.xpath("//a.Row[@text='" + name));
    driver.findElement(By.xpath(String.format("//a.Row[@text='%s']", name)));
    driver.findElement(By.xpath(String.format("//a.Row[@text='%s']/a.Cell[@text='%s']", name, name)));
    driver.findElement(By.xpath(String.format("//a.Row[@text='%s']", name) + "/a.Cell"));
    driver.findElement(By.xpath("//a.Row[@text='NAME']".replace("NAME", name)));
    driver.findElement(By.xpath(i > 0 ? "//a.Row" : "//a.Cell"));
    driver.findElementByXPath("//a.Row");
    driver.findElement(By.xpath("//a.Row[@text='C:\\\\temp \"x\" 100%']"));
    driver.findElement(By.xpath("//div[@id='web']"));
    driver.get("//cdn.example.com/lib.js");
  }

  boolean isToastShown() {
    return driver.findElements(By.xpath("//*[contains(@text, 'Saved')]")).size() > 0;
  }
}
